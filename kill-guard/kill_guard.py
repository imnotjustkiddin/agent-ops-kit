#!/usr/bin/env python3
"""Claude Code PreToolUse hook on Bash: no killing processes by name or pattern.

`pkill node` or `killall python3` ends every match on the machine, including other agents' runs and your own
servers. This hook blocks those (exit 2) and tells the agent to stop the process it started, by its PID.

It reads the command the way a shell would, roughly: quoted text is data, so `git commit -m "drop pkill"` passes.
It catches honest mistakes. It is not a security wall; the README lists what gets past it. If it cannot read the
call it exits 1, which Claude Code shows as an error but does not treat as a block. Standard library only.
"""
import json
import os
import re
import sys

BY_NAME = {"pkill", "killall", "killall5", "skill"}
FINDERS = {"pgrep", "pidof", "ps", "lsof", "fuser"}  # commands that look processes up
SHELLS = {"sh", "bash", "zsh", "dash", "ksh"}
KEYWORDS = {"if", "then", "else", "elif", "while", "until", "do", "!", "{", "}", "coproc"}
# Commands that run another command, with their options that take a separate value.
WRAPPERS = {
    "sudo": {"-u", "-g", "-h", "-p", "-C", "-T", "-r", "-t", "--user", "--group", "--host", "--prompt", "--chdir"},
    "doas": {"-u", "-C"}, "env": {"-u", "-C", "-P", "--unset", "--chdir"},
    "nohup": set(), "setsid": set(), "time": set(), "command": set(), "builtin": set(), "exec": {"-a"},
    "nice": {"-n", "--adjustment"}, "ionice": {"-c", "-n", "--class", "--classdata"}, "caffeinate": {"-t", "-w"},
    "stdbuf": {"-i", "-o", "-e", "--input", "--output", "--error"}, "busybox": set(),
    "timeout": {"-s", "-k", "--signal", "--kill-after"}, "gtimeout": {"-s", "-k", "--signal", "--kill-after"},
    "xargs": {"-I", "-J", "-R", "-n", "-P", "-L", "-d", "-E", "-s", "-S", "-a", "--max-args", "--max-procs",
              "--max-lines", "--max-chars", "--delimiter", "--arg-file"},
}
ASSIGNMENT = re.compile(r"^[A-Za-z_]\w*\+?=")
HEREDOC = re.compile(r"<<(-?)[ \t]*(['\"]?)\\?([A-Za-z_]\w*)\2")


def _closing(text, start):
    """Index of the ")" that closes a "$(" whose body starts at `start`, skipping quoted text."""
    depth, quote, i = 1, "", start
    while i < len(text):
        c = text[i]
        if c == "\\" and quote != "'":
            i += 1
        elif quote:
            quote = "" if c == quote else quote
        elif c in "'\"":
            quote = c
        elif not text.startswith("<<<", i - 1) and (m := HEREDOC.match(text, i)):
            end = re.compile(r"^\t*" + m[3] + r"$", re.M).search(text, m.end())
            i = end.end() - 1 if end else len(text)  # a heredoc body can hold stray quotes and brackets
        elif c in "()":
            depth += 1 if c == "(" else -1
            if not depth:
                return i
        i += 1
    return len(text)


def split(text):
    """The simple commands in a shell line: (words, inner, heredoc) for each.

    `inner` holds the text of every $(...) or `...` used by that command. `heredoc` is the text fed to it."""
    commands, words, inner, docs, waiting = [], [], [], [], []
    word, quote, i = None, "", 0
    target = False  # the next word is a file that output goes to, not part of the command

    def end_word():
        nonlocal word, target
        if word is not None and not target:
            words.append(word)
        target = target and word is None
        word = None

    def end_command():
        nonlocal words, inner, target
        end_word()
        target = False
        if words or inner:
            commands.append((words, inner, []))
        words, inner = [], []

    while i < len(text):
        c = text[i]
        if quote == "'":
            if c == "'":
                quote = ""
            else:
                word += c
        elif c == "\\":
            i += 1
            if i < len(text) and text[i] != "\n":
                word = (word or "") + text[i]
        elif text.startswith("$(", i) or c == "`":
            if c == "`":
                end = text.find("`", i + 1)
                end = len(text) if end < 0 else end
                body = text[i + 1:end]
            else:
                end = _closing(text, i + 2)
                body = text[i + 2:end]
            inner.append(body)
            word = (word or "") + "$()"
            i = end
        elif c == '"':
            quote = "" if quote else '"'
            word = word or ""
        elif quote:
            word += c
        elif c == "'":
            quote, word = "'", word or ""
        elif c == "#" and word is None:
            end = text.find("\n", i)
            i = (len(text) if end < 0 else end) - 1
        elif text.startswith("<<<", i):
            end_word()
            i += 2
        elif text.startswith("<<", i) and (m := HEREDOC.match(text, i)):
            end_word()
            waiting.append((len(commands), m[3], bool(m[1])))
            i = m.end() - 1
        elif c in "<>" and text[i + 1:i + 2] != "(" or c == "&" and text[i + 1:i + 2] == ">":
            if word is not None and word.isdigit():
                word = None  # the 2 in 2>&1
            end_word()
            target = True
            while text[i + 1:i + 2] and text[i + 1] in "<>&|":
                i += 1
        elif c in ";&|()\n":
            end_command()
            if c == "\n":
                for index, tag, tabs in waiting:  # skip each heredoc body: it is input, not commands
                    body = []
                    while i + 1 < len(text):
                        end = text.find("\n", i + 1)
                        end = len(text) if end < 0 else end
                        line, i = text[i + 1:end], end
                        if (line.lstrip("\t") if tabs else line) == tag:
                            break
                        body.append(line)
                    docs.append((index, "\n".join(body)))
                waiting = []
        elif c in " \t\r":
            end_word()
        else:
            word = (word or "") + c
        i += 1
    end_command()
    for index, body in docs:
        if index < len(commands):
            commands[index][2].append(body)
    return commands


def unwrap(words):
    """(program, arguments, came_through_xargs), looking past assignments, keywords, sudo, timeout and the like."""
    i, xargs = 0, False
    while i < len(words):
        name = os.path.basename(words[i])
        if ASSIGNMENT.match(words[i]) or words[i] in KEYWORDS:
            i += 1
        elif name in WRAPPERS:
            i += 1
            while i < len(words) and words[i].startswith("-"):
                if name == "env" and (m := re.match(r"(?:-S|--split-string=?)(.*)", words[i], re.S)):
                    rest = [m[1]] if m[1] else words[i + 1:i + 2]
                    return "eval", rest + words[i + (1 if m[1] else 2):], xargs  # one string that env splits up
                if name == "command" and words[i] in ("-v", "-V"):
                    return "", [], False  # only asks where a command is
                i += 2 if words[i] in WRAPPERS[name] else 1
            if name in ("timeout", "gtimeout"):
                i += 1  # the duration
            xargs = xargs or name == "xargs"
        else:
            return name, words[i + 1:], xargs
    return "", [], xargs


def _looks_up(text, depth):
    return depth < 5 and any(unwrap(w)[0] in FINDERS or any(_looks_up(t, depth + 1) for t in inner)
                             for w, inner, _ in split(text))


def _kill_targets(args):
    """The PIDs a `kill` is aimed at, without its signal option."""
    if not args or args[0] in ("-l", "-L"):
        return []
    if args[0] in ("-s", "-n"):
        args = args[2:]
    elif args[0].startswith("-") and args[0] != "--":
        args = args[1:]
    return args[1:] if args[:1] == ["--"] else args


def reason(command, depth=0):
    """Why this command is blocked, or None."""
    for words, inner, heredoc in split(command):
        name, args, xargs = unwrap(words)
        nested = list(inner)
        if name in BY_NAME:
            return f"`{name}` picks processes by name or pattern"
        if name == "fuser" and any(a == "--kill" or re.fullmatch(r"-[a-z]*k[a-z]*", a) for a in args):
            return "`fuser -k` kills whatever is using a file or port"
        if name == "kill":
            if xargs:
                return "`xargs kill` kills a list of processes you have not looked at"
            if any(re.fullmatch(r"[+-]?\d+", t) and int(t) <= 0 for t in _kill_targets(args)):
                return "`kill 0`, `kill -1` and negative numbers signal a whole group or every process"
            if any(_looks_up(t, 0) for t in inner):
                return "`kill $(pgrep ...)` and the like kill every match of a search"
        if name == "su":
            nested += [b for a, b in zip(args, args[1:]) if a in ("-c", "--command")]
        if name in SHELLS:
            flag = next((n for n, a in enumerate(args) if re.fullmatch(r"-[a-z]*c", a)), None)
            nested += args[flag + 1:flag + 2] if flag is not None else heredoc
        elif name == "eval":
            nested.append(" ".join(args))
        for text in nested if depth < 5 else []:
            if why := reason(text, depth + 1):
                return why
    return None


def main():
    try:
        event = json.load(sys.stdin)
        why = reason(str(event["tool_input"].get("command", ""))) if event.get("tool_name") == "Bash" else None
    except Exception as exc:
        print(f"kill-guard could not check this call, so it was allowed: {exc}", file=sys.stderr)
        return 1
    if why:
        print(f"kill-guard blocked this: {why}, so it can take down other runs on this machine. Stop only a process "
              "you started, by its PID (`cmd & pid=$!` then `kill $pid`), or bound a command that may hang with "
              "`timeout`. If it really must be a pattern, ask the person to run it.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
