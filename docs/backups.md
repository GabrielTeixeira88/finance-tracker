# Backups

The app backs up your data by itself. Each backup is a complete copy of the database, kept in
the `backups` folder of your data folder:

| System  | Folder                                                         |
| ------- | -------------------------------------------------------------- |
| Windows | `%APPDATA%\finance-tracker\backups`                            |
| macOS   | `~/Library/Application Support/finance-tracker/backups`        |
| Linux   | `$XDG_DATA_HOME/finance-tracker/backups` (or `~/.local/share`) |

With `FINANCE_TRACKER_DATA_DIR` set, the `backups` folder is inside that folder instead.

## When the app makes one

- **Every day,** when the app starts and while it runs, if it has made no backup in the last
  24 hours. The newest 30 of these are kept, and older ones are deleted.
- **Before an update** changes how the database is organized. These are kept until you delete
  them.
- **When you ask,** with **Fazer uma cópia agora** (**Make a backup now**) in Settings, under
  Cópias de segurança. These are kept until you delete them too.

The file name says when the backup was made, in UTC, and why, for example
`finance-tracker-2026-12-09T15-30-05-123Z-daily.db`. Backups made before an update end in
`-update.db`, and those you asked for in `-manual.db`. Settings shows the folder and the newest
backups.

How the copies are made is explained in decision 18 of [decisions.md](decisions.md).

## Keeping a copy somewhere else

The backups are on the same disk as your data, so they don't help if that disk fails or the
computer is lost. Now and then, copy the `backups` folder to another place you trust, such as an
external drive. The app never uploads anything.

Backups hold all your financial data. Keep them as private as the data itself, and never add
them to a Git repository.

## Restoring a backup

1. **Stop the app,** with <kbd>Ctrl</kbd>+<kbd>C</kbd> in the terminal where it runs.
2. **Open the data folder,** the one that holds `backups`.
3. **Put the current data aside.** Make a folder there named `before-restore`, and move
   `finance-tracker.db` into it, along with `finance-tracker.db-wal` and
   `finance-tracker.db-shm` if they are there. Nothing is lost: you can move them back.
4. **Copy the backup in.** Copy the backup you want from `backups` into the data folder, and
   rename the copy `finance-tracker.db`.
5. **Start the app** with `pnpm start`. A backup from an older version of the app is brought up
   to date when it opens, after a backup of it is made.
