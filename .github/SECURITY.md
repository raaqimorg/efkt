# Security Policy

## Reporting a vulnerability

Never open a public issue for a vulnerability. Report it privately: on the repository's **Security** tab, select **Report a vulnerability**, with the details and the steps to reproduce it.

We acknowledge each report, and fix the problem with you before any public disclosure.

## Scope

efkt is a command-line tool. It reads source files and writes a report to stdout. It makes no network requests, runs no code it reads, and writes no files. Only `main` and the latest release are supported.

In scope:

- A crash, a hang, or unbounded memory use for any file or option it accepts.
- A way to make efkt read outside the path it was given, other than `.gitignore` files in parent folders up to the Git repository root.
- A way to make efkt write a file, or run code from the files it scans.
- A problem in the build or the GitHub Actions workflows, such as a compromised dependency.

A wrong category is not a security issue. Report it with the **Bug report** form.
