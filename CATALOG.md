# Tool directory

[Start with a scheduled job](README.md) · [Course kits](kits/)


A **hook** is a script Claude Code runs by itself at a set moment, such as before each command. The rest are commands you or your agent run.

### Stop an agent doing damage

Hooks and checks for Claude Code sessions and the jobs you run with them.

| Tool | What it does |
| --- | --- |
| [kill-guard](kill-guard/) | Blocks recognized process-name and group signals in Bash commands. Scripts and aliases can pass. |
| [injection-guard](injection-guard/) | Checks configured sends against recorded external text. A missing recipient match does not prove consent. |
| [model-pick](model-pick/) | Requires an explicit nonblank model string for covered agents. It does not verify availability. |
| [finish-check](finish-check/) | Requests up to two retries by default. A session can still finish with failing tests. |
| [token-cap](token-cap/) | Checks estimated transcript usage between steps. One reply can overshoot. |
| [risk-audit](risk-audit/) | Reviews a declared inventory for missing safeguards. It cannot verify real permissions. |
| [agent-habits](agent-habits/) | Two skills and two read-only agents: check what the reader sees, and find the rules before work |

### Guard your repo

Run these in CI or before you commit.

| Tool | What it does |
| --- | --- |
| [size-guard](size-guard/) | Checks large files in the selected Git snapshot. Intermediate commits can still contain large files. |
| [test-tamper-guard](test-tamper-guard/) | Flags missing tests, new skips and fewer assertions. It cannot judge assertion quality. |
| [prompt-budget](prompt-budget/) | Compares approximate prompt sizes with saved limits and reports missing files. |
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
| [proof-of-output](proof-of-output/) | Checks file freshness, size and common placeholder text. It cannot establish who wrote a file. |
| [backup-check](backup-check/) | Backs up named files, verifies a temporary restore and prunes only recognized copies. |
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
| [writing-check](writing-check/) | Compares names, links, numbers and quotes. A human must check meaning. |
| [voice-bank](voice-bank/) | Finds a person's own real lines by tag, so a draft can quote them word for word |
| [cited-answers](cited-answers/) | Answers from a folder of pages with page and line, or says it does not know |
| [grade-to-a-plus](grade-to-a-plus/) | Example score calculator for two supplied ratings. It cannot establish reviewer independence. |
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
