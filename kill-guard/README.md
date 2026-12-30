# kill-guard

A Claude Code hook that stops an agent from killing processes by name or pattern.

**It catches honest mistakes. It is not a security wall.**

## The problem

`pkill node` or `killall python3` ends every match on the machine. That can take down other agents' runs, a build, or your own dev server.

## What it blocks

- `pkill`, `killall`, `killall5` and `skill`
- `fuser -k`
- `xargs kill`, such as `ps aux | grep x | awk '{print $2}' | xargs kill`
- `kill $(pgrep x)`, and the same with `pidof`, `ps`, `lsof` or `fuser`
- `kill 0`, `kill -9 -1` and `kill` on a negative number

It looks past `sudo`, `timeout`, `env`, `nohup` and the like, and inside `bash -c`, `eval` and `$(...)`. Quoted text is data, so `git commit -m "stop using pkill"` passes.

`kill 12345`, `kill $pid`, `kill %1` and `kill $(cat server.pid)` pass.

## Run it

```console
$ python3 kill_guard.py < sample_blocked.json
kill-guard blocked this: `pkill` picks processes by name or pattern, so it can take down other runs on this machine. Stop only a process you started, by its PID (`cmd & pid=$!` then `kill $pid`), or bound a command that may hang with `timeout`. If it really must be a pattern, ask the person to run it.
$ echo $?
2
$ python3 kill_guard.py < sample_allowed.json
$ echo $?
0
```

## Install it

**As a plugin.** In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install kill-guard --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md). The hook is wired for you.

**By hand.** Copy `kill_guard.py` to `.claude/hooks/` in your project and add the block in `settings.example.json` to `.claude/settings.json`.

There is no override for the agent. If you need a pattern kill, run it in your own terminal.

## What it does not catch

- **Scripts and other languages.** `./stop-all.sh`, `npm run stop`, or `os.system("pkill x")` inside Python.
- **Loops over a search.** `pgrep x | while read p; do kill $p; done`, or a PID saved to a variable first.
- **Indirection.** A command name in a variable, an alias, text piped into `sh` or fed to it with `<<<`, `xargs sh -c`, `$'...'` quoting, a `function name { }` body, `trap`, `watch`, `find -exec`, or a command sent over `ssh`.
- **A wrong PID.** `kill 4242` passes, whoever owns process 4242. So does `kill -- -$pid`, which stops a whole group.
- **Other ways to stop things**, such as `docker kill`, `systemctl stop` or a process manager.
- **Other tools.** It only checks the Bash tool.

It will block some safe commands, such as `pkill -P $$`, which only ends your own child processes.

It fails open: if it can't read the call, it prints an error and the call goes ahead.

## Tests

`python3 -m unittest`
