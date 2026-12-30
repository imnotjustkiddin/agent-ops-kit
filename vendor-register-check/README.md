# vendor-register-check

Flags a connected tool that has no row in your vendor register.

## The problem

Someone connects a new tool in an afternoon. Months later nobody knows who owns the account, how to sign in, or how to get the data out.

## The choice we made

The code already says what is connected: MCP server names, secret variable names, and secrets used in CI. Compare that with the register and fail on any tool with no row, or a row with blanks you care about.

## Install it in Claude Code

In Claude Code 2.1.275 or later, one line installs it:

```
/plugin install vendor-register-check --marketplace imnotjustkiddin/agent-ops-kit
```

For older versions, see the [main README](../README.md).

## Run it

Literal dot and bracket Actions secret references are checked. Dynamic indexing requires manual review.

See `vendors.example.yaml` and `sample/`.

```console
$ python3 vendor_register_check.py vendors.example.yaml
NO ROW  pixelco (found in sample/env.example)
BLANK   Example Board: exit_path
note    Sample Pay: has a row, not found in any source
4 connected tool(s), 1 without a row, 1 row(s) with blanks
```

`ACME_MAIL_API_KEY` is read as the tool `acme_mail`, which matches the row `Acme Mail`. Spaces, dashes, dots, underscores and case are ignored. Use `aliases` for other spellings and `ignore` for names that are not vendors.

## What it does not catch

- A tool that leaves no trace in the files you point it at, such as one somebody signed up for in a browser. Add those to a `lists` file.
- Variables with other endings, such as `DATABASE_URL`.
- Whether a row is true. A filled column is not a checked one.
- Cost, contracts or renewal dates. See due-dates for dates.

## Tests

`python3 -m unittest`
