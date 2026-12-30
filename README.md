# agent-ops-kit

27 small tools that keep agents and scheduled jobs in bounds. Each one does a single job, such as stopping a bad send or picking the next ticket.

Written and maintained by Jake Hay. Each tool is short enough to read in one sitting. All sample data is made up.

## The tools

| Tool | What it does |
| --- | --- |
| [presend-gate](presend-gate/) | Checks an email sequence for format and spam problems before it goes out |
| [planner](planner/) | Picks which tickets a worker takes next, and says why it skipped the rest |
| [budget-ladder](budget-ladder/) | Picks the cheapest option that can do the job, and the budget with the most room |
| [voice-bank](voice-bank/) | Finds a person's own real lines by tag, so a draft can quote them word for word |
| [circuit-breaker](circuit-breaker/) | Stops a scheduled job that keeps failing for the same reason |
| [size-guard](size-guard/) | Fails a change that adds a large file to your git repo |
| [model-pick](model-pick/) | Claude Code hook: blocks a subagent that starts without a named model |
| [injection-guard](injection-guard/) | Claude Code hook: blocks a send to an address or link that came from fetched text |
| [kill-guard](kill-guard/) | Claude Code hook: blocks a kill by process name or pattern |
| [finish-check](finish-check/) | Claude Code hook: keeps a session going while your tests fail |
| [token-cap](token-cap/) | Claude Code hook: stops a session once it passes your token limit |
| [agent-habits](agent-habits/) | Two skills and two read-only agents: check what the reader sees, and find the rules before work |
| [carousel-slides](carousel-slides/) | Checks a slide spec, then renders it to slide images |
| [cited-answers](cited-answers/) | Answers from a folder of pages with page and line, or says it does not know |
| [contrast-check](contrast-check/) | Checks colour contrast in CSS files or colour pairs |
| [grade-to-a-plus](grade-to-a-plus/) | Grades work from a score sheet and two graders, and names one next fix |
| [jump-cut-audio](jump-cut-audio/) | Overlaps speech across cuts so jump cuts sound smooth, and flags clipped words |
| [mail-domain-check](mail-domain-check/) | Reads a domain's SPF, DKIM and DMARC records and DMARC report files |
| [mp3-chapters](mp3-chapters/) | Writes chapter marks into an MP3 without re-encoding it |
| [outlier-score](outlier-score/) | Scores each post against its creator's own normal, from a CSV you export |
| [prompt-budget](prompt-budget/) | Fails when a prompt file grows past its saved baseline |
| [proof-of-output](proof-of-output/) | Checks that a scheduled job really made something |
| [risk-audit](risk-audit/) | Fails a job that reads private data and outside text and can send, with no guard |
| [session-cost](session-cost/) | Shows where tokens went in your local Claude Code sessions |
| [site-check](site-check/) | Finds broken links and missing titles and tags on a folder or a site you own |
| [test-tamper-guard](test-tamper-guard/) | Fails a change that deletes or weakens tests or checks |
| [writing-check](writing-check/) | Finds signs of machine writing and checks that a rewrite kept the facts |

## Install in Claude Code

This repo is a plugin marketplace. In Claude Code, add it once, then install only the tools you want:

```
/plugin marketplace add imnotjustkiddin/agent-ops-kit
/plugin install presend-gate@agent-ops-kit
/plugin install planner@agent-ops-kit
/plugin install budget-ladder@agent-ops-kit
/plugin install voice-bank@agent-ops-kit
/plugin install circuit-breaker@agent-ops-kit
/plugin install size-guard@agent-ops-kit
/plugin install model-pick@agent-ops-kit
/plugin install injection-guard@agent-ops-kit
/plugin install kill-guard@agent-ops-kit
/plugin install finish-check@agent-ops-kit
/plugin install token-cap@agent-ops-kit
/plugin install agent-habits@agent-ops-kit
/plugin install carousel-slides@agent-ops-kit
/plugin install cited-answers@agent-ops-kit
/plugin install contrast-check@agent-ops-kit
/plugin install grade-to-a-plus@agent-ops-kit
/plugin install jump-cut-audio@agent-ops-kit
/plugin install mail-domain-check@agent-ops-kit
/plugin install mp3-chapters@agent-ops-kit
/plugin install outlier-score@agent-ops-kit
/plugin install prompt-budget@agent-ops-kit
/plugin install proof-of-output@agent-ops-kit
/plugin install risk-audit@agent-ops-kit
/plugin install session-cost@agent-ops-kit
/plugin install site-check@agent-ops-kit
/plugin install test-tamper-guard@agent-ops-kit
/plugin install writing-check@agent-ops-kit
```

Then run `/reload-plugins`, or start a new session.

- **model-pick**, **injection-guard**, **kill-guard**, **finish-check** and **token-cap** are hooks. They run on their own once installed. Read their READMEs first, since they block tool calls or keep a session going. injection-guard needs a config for your own tools, and its `onFailure` setting needs Claude Code v2.1.295 or later. finish-check needs your test command and token-cap needs your limit; both do nothing until set.
- The hooks catch honest mistakes. They are not a security wall.
- The others add a skill that tells the agent how to run the tool, such as `/presend-gate:presend-gate`.

You need `python3` (3.10 or newer) on your PATH. budget-ladder, circuit-breaker, planner and presend-gate also need PyYAML.

To remove a tool, run `/plugin uninstall presend-gate@agent-ops-kit`.

## Kits

[kits/](kits/) holds nine whole working systems on made-up data, from sales to bookkeeping, each with a course on jakehay.com. They need Node 20 or newer.

## Quickstart

You need Python 3.10 or newer. The only package to install is PyYAML. A few tools use ffmpeg or Chrome if you have them. From the folder you cloned:

```console
$ python3 -m venv .venv
$ . .venv/bin/activate
$ pip install -q -r requirements.txt
$ python3 run_tests.py
ok   budget-ladder: 10 tests
...
ok   plugin manifests: 6 tests
```

Then try one:

```console
$ cd presend-gate
$ python3 presend_gate.py sample_sequence.json --config gate.example.yaml
PASS
```

Each folder stands alone. Copy the one you want into your own project and read its README first. The size-guard tests also need `git`. The tools are built for macOS and Linux, not Windows.

## What's next

We'll add more tools as we clean them up. If something here breaks for you, open an issue.

## License

[MIT](LICENSE). To report a security problem, see [SECURITY.md](SECURITY.md).
