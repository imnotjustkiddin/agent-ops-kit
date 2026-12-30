# publish-desk

One door for scheduled posts, so nothing goes out twice, too often or half written.

## The problem

When several scripts and people can post, the same line goes out twice, a channel gets five posts in a day, or a placeholder ships.

## The choice we made

Every post goes into one queue file. The desk checks it and writes the good ones to an outbox file. It never calls a real service. Your sender reads only the outbox.

It refuses a post with a missing field, unknown channel, passed time, text over the limit, banned word, `{{variable}}`, `TODO`, `TBD` or missing media file. It also refuses the same text twice on one channel (case and spacing ignored), a reused id, and anything over the channel's daily cap.

It is a dry run until you add `--go`. To pause, set `paused: true` or create `<outbox>.pause`.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install publish-desk --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

Media must be a relative path inside the queue folder. The desk checks JPEG, PNG, WebP or MP4 headers and records `media_sha256`. Before attaching anything, resolve the path under the same root, validate the format and compare the digest of the bytes you will send. Run the same command with `--check-media` instead of `--go` to verify the outbox. The desk cannot enforce a separate sender’s behavior or prevent a change after that check.

```console
$ python3 publish_desk.py sample/queue.json --config sample/desk.yaml --outbox outbox.jsonl
WOULD APPROVE p1
REFUSE p2: duplicate text on this channel
WOULD APPROVE p3
REFUSE p4: unfinished placeholder; banned word 'guaranteed'
REFUSE p5: daily cap reached for 2030-05-01
2 would be written, 3 refused
```

With `--go`, the two good posts are added to the outbox. Running it again reports them as `ALREADY`. Exit 0 means nothing was refused, 1 means a post was refused or the desk is paused, 2 means bad input.

## Limits

- It sends nothing, and it does not know whether your sender sent a line. Your sender has to track that.
- It can't pull back a post already in the outbox. Pausing only stops new approvals.
- A reworded duplicate passes. So does the same text on another channel.
- It does not check that a post is true, allowed or any good, or judge media beyond checking the file signature.
- Delete or trim the outbox and it forgets those posts.
- It needs macOS or Linux.

## Tests

`python3 -m unittest`
