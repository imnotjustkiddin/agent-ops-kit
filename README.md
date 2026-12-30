# agent-ops-kit

Small tools that keep AI agents and scheduled jobs in bounds. Each one does a single job, such as blocking a bad kill command or checking an email before it goes out.

There are 43. You don't need them all: each folder stands alone, so take the one you want. Most are a single Python file you can read in one sitting. All sample data is made up. Written and maintained by Jake Hay.

## Start here

Pick the line that sounds like your week:

- **An agent ran `pkill node` and took down your other work.** Use [kill-guard](kill-guard/).
- **An agent said "done" and the tests were failing.** Use [finish-check](finish-check/), with [test-tamper-guard](test-tamper-guard/) so it can't pass by deleting a test.
- **A nightly job failed for a week and nobody saw.** Use [proof-of-output](proof-of-output/).
- **You want to know where your tokens went.** Use [session-cost](session-cost/). It reads your local logs and sends nothing.

To try one with nothing to install but Python 3.10 or newer:

```console
$ git clone https://github.com/imnotjustkiddin/agent-ops-kit
$ cd agent-ops-kit/kill-guard
$ python3 kill_guard.py < sample_blocked.json
```

It prints why the command was blocked. In Claude Code, the agent sees that message and the command does not run.

## The tools

A **hook** is a script Claude Code runs by itself at a set moment, such as before each command. The rest are commands you or your agent run.

### Stop an agent doing damage

Hooks and checks for Claude Code sessions and the jobs you run with them.

| Tool | What it does |
| --- | --- |
| [kill-guard](kill-guard/) | Hook: blocks a kill by process name or pattern |
| [injection-guard](injection-guard/) | Hook: blocks a send to an address or link that came from fetched text |
| [model-pick](model-pick/) | Hook: blocks a subagent that starts without a named model |
| [finish-check](finish-check/) | Hook: keeps a session going while your tests fail |
| [token-cap](token-cap/) | Hook: stops a session once it passes your token limit |
| [risk-audit](risk-audit/) | Fails a job that reads private data and outside text and can send, with no guard |
| [agent-habits](agent-habits/) | Two skills and two read-only agents: check what the reader sees, and find the rules before work |

### Guard your repo

Run these in CI or before you commit.

| Tool | What it does |
| --- | --- |
| [size-guard](size-guard/) | Fails a change that adds a large file to your git repo |
| [test-tamper-guard](test-tamper-guard/) | Fails a change that deletes or weakens tests or checks |
| [prompt-budget](prompt-budget/) | Fails when a prompt file grows past its saved baseline |
| [release-check](release-check/) | Gives a go or no-go from a release checklist, where unknown means no |
| [vendor-register-check](vendor-register-check/) | Flags a connected tool that has no row in your vendor register |
| [stale-docs](stale-docs/) | Raises an alarm when a living document is too old |

### Run jobs while you sleep

For cron jobs and other work nobody is watching.

| Tool | What it does |
| --- | --- |
| [night-runner](night-runner/) | Runs a list of jobs unattended with a lock, timeouts and a stop after repeated failures |
| [circuit-breaker](circuit-breaker/) | Stops a scheduled job that keeps failing for the same reason |
| [work-gate](work-gate/) | Checks with plain code whether there is work before you pay for a model to look |
| [proof-of-output](proof-of-output/) | Checks that a scheduled job really made a fresh file, not an empty one |
| [backup-check](backup-check/) | Makes a backup of named files and proves a restore works |
| [planner](planner/) | Picks which tickets an agent takes next, and says why it skipped the rest |
| [budget-ladder](budget-ladder/) | Picks the cheapest option that can do the job, and the budget with the most room |
| [session-cost](session-cost/) | Shows where tokens went in your local Claude Code sessions |
| [owner-board](owner-board/) | A read-only local page of jobs, decisions, dates and spend that shows what is stale |
| [due-dates](due-dates/) | A calendar of obligations and renewals that warns by owner |

### Send email and handle customers

Checks to run before anything reaches a person. None of these send mail.

| Tool | What it does |
| --- | --- |
| [presend-gate](presend-gate/) | Checks an email sequence for format and spam problems before it goes out |
| [mail-domain-check](mail-domain-check/) | Reads a domain's SPF, DKIM and DMARC records and DMARC report files |
| [lead-intake](lead-intake/) | Checks every lead for duplicates and opt-outs before you import it |
| [suppression-merge](suppression-merge/) | Merges opt-out exports from several tools into one list |
| [follow-up-timing](follow-up-timing/) | Gives each contact's next touch date, counting only the days you send on |
| [pocket-crm](pocket-crm/) | A one-file local CRM for people, companies, touches and next steps |
| [support-safety-check](support-safety-check/) | Screens a support reply draft for private data, risk words and promises |
| [privacy-request-clock](privacy-request-clock/) | Due dates for data requests from a simple file. Not legal advice |

### Write, publish and check pages

For posts, docs and websites.

| Tool | What it does |
| --- | --- |
| [writing-check](writing-check/) | Finds signs of machine writing and checks that a rewrite kept the facts |
| [voice-bank](voice-bank/) | Finds a person's own real lines by tag, so a draft can quote them word for word |
| [cited-answers](cited-answers/) | Answers from a folder of pages with page and line, or says it does not know |
| [grade-to-a-plus](grade-to-a-plus/) | Grades work from a score sheet and two graders, and names one next fix |
| [publish-desk](publish-desk/) | Checks scheduled posts, caps and duplicates, then writes an approved outbox file |
| [outlier-score](outlier-score/) | Scores each post against its creator's own normal, from a CSV you export |
| [carousel-slides](carousel-slides/) | Checks a slide spec, then renders it to slide images |
| [site-check](site-check/) | Finds broken links and missing titles and tags on a folder or a site you own |
| [contrast-check](contrast-check/) | Checks colour contrast in CSS files or colour pairs |

### Edit audio and video

Work from cut lists and word timings.

| Tool | What it does |
| --- | --- |
| [jump-cut-audio](jump-cut-audio/) | Overlaps speech across cuts so jump cuts sound smooth, and flags clipped words |
| [video-cut-rules](video-cut-rules/) | Refuses a video cut list that clips words, overlaps or leaves dead air |
| [mp3-chapters](mp3-chapters/) | Writes chapter marks into an MP3 without re-encoding it |

## Install in Claude Code

This repo is a plugin marketplace. In Claude Code, add it once, then install the tools you want by name:

```
/plugin marketplace add imnotjustkiddin/agent-ops-kit
/plugin install kill-guard@agent-ops-kit
```

Then run `/reload-plugins`, or start a new session. To remove one, run `/plugin uninstall kill-guard@agent-ops-kit`.

- **Hooks** run on their own once installed, and they block tool calls or keep a session going, so read the README first. finish-check needs your test command and token-cap needs your limit; both do nothing until set. injection-guard needs a config for your own tools, and its `onFailure` setting needs Claude Code v2.1.295 or later.
- **The hooks catch honest mistakes. They are not a security wall.** Each README lists what gets past it.
- **The others** add a skill that tells the agent how to run the tool, such as `/presend-gate:presend-gate`.

## What you need

- Python 3.10 or newer, as `python3` on your PATH. The Python that comes with macOS is older.
- macOS or Linux, not Windows.
- PyYAML for these tools only: backup-check, budget-ladder, circuit-breaker, due-dates, night-runner, planner, presend-gate, proof-of-output, publish-desk, release-check, risk-audit, stale-docs, vendor-register-check and work-gate. The rest need no packages.
- `git`, `dig`, ffmpeg or Chrome for a few tools. Their READMEs say so.

To set up PyYAML and run every test, from the folder you cloned:

```console
$ python3 -m venv .venv
$ . .venv/bin/activate
$ pip install -q -r requirements.txt
$ python3 run_tests.py
```

## Kits

[kits/](kits/) is a separate set: ten whole working systems on made-up data, from sales to bookkeeping. They need Node 20.11 or newer, and no Python. Each has its own guide, `START-HERE.md`, and a course on jakehay.com.

## Help and changes

If something breaks for you, open an issue. To send a fix, see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).
