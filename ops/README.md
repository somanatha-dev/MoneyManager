# Backups

This folder also has three programs that have their own places in [DEPLOY.md](../DEPLOY.md): `where.js` finds the line of code behind [a phone's error report](../DEPLOY.md#error-reports), `live.js` asks the real server whether it is well, and `phones.js` sends [small fixes](../DEPLOY.md#small-fixes) to the phones.

Once a day this computer copies the whole database of the real server, encrypts it, opens it again to check it, and puts a second copy into a cloud folder. On a bad day, go straight to [RESTORE.md](RESTORE.md).

**What it cannot do:** the computer has to be on. If it is off for a week, there is no backup for a week. It makes up for a missed one within an hour after it is switched on, and you get an email when none has worked for two days.

## Setting it up

This takes about 20 minutes, once. You need [Docker Desktop](https://www.docker.com/products/docker-desktop/), which should start by itself when you sign in to Windows. The names on the pages may differ a little.

1. **A database user that can only read.** In [Atlas](https://cloud.mongodb.com), open **Database Access** and add a user:
   - Name `backup`, with a password that Atlas makes for you. Keep it for step 2.
   - Under **Specific Privileges** choose the role `read`, and as the database the name of yours. It is at the end of `MONGODB_URI` on Render, between the last `/` and the `?`. Give it no other role.
2. **Its address.** In Atlas, choose **Connect → Drivers** and copy the address. Change three things in it: the user is `backup`, the password is the new one, and the name of the database goes between the last `/` and the `?`:

   `mongodb+srv://backup:<password>@cluster0.abcde.mongodb.net/<name>?retryWrites=true`

   Nothing of the `<` and `>` stays.

3. **The way in.** Under **Network Access**, Atlas has to allow the internet address of this computer. If `0.0.0.0/0` is in the list, it already does.
4. **The emails.** Make a free account at [healthchecks.io](https://healthchecks.io) and add a check called `MoneyManager backup`. Schedule: simple, **period 1 day, grace time 1 day**. Copy its address, which begins with `https://hc-ping.com/`.
5. **A cloud folder for the second copy,** so that a stolen or broken laptop does not take the backups with it. [Google Drive for desktop](https://www.google.com/drive/download/) is free and appears as its own drive, mostly `G:`. Any other cloud folder does too, and so does a USB disk that is always plugged in. A folder called OneDrive is not enough: look whether the program is running. Nobody but you can read what is uploaded.
6. **Everything else.** Open PowerShell from the Start menu, go to the main folder of this project and run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File ops\Install-Backup.ps1
   ```

   It shows the key for your backups once, asks for the two addresses and the folder, makes the first backup and tells Windows to make one every day from 21:00 on.

**The key is the only way into your backups.** Nobody can make it again. Put it into your password manager and write it on paper. It is not stored on this computer, and it must never be pasted into a chat.

Compare the numbers of the first backup with the app: the people under **People** in the super admin page, together with yourself, and the ledgers, which is everyone who has started entering something.

## Every day

| What | Where or how |
| --- | --- |
| Backups | `C:\MoneyManagerBackups`, and a copy in the folder you chose |
| What happened | `C:\MoneyManagerBackups\backup.log`. It has numbers only, no names and no amounts. The Task Scheduler of Windows always says that it worked, so do not go by that |
| One more right now | `powershell -ExecutionPolicy Bypass -File C:\MoneyManagerBackups\program\Run-Backup.ps1` |
| Practise restoring | `powershell -ExecutionPolicy Bypass -File ops\Restore.ps1`, see [RESTORE.md](RESTORE.md#practising) |
| Change a setting | Run `Install-Backup.ps1` again. Whatever you leave empty stays as it is |
| After a new version of the server | Run `Install-Backup.ps1` again, because backups are checked with the code of the server |
| Stop it for good | `Unregister-ScheduledTask 'MoneyManager backup'` |

**What is kept:** all backups of the last 7 days that have one, then the last one of each of 4 weeks and 12 months. While something is wrong, nothing old is deleted.

**An email says that it is down.** Look at the end of `backup.log`:

| It says | What to do |
| --- | --- |
| The database does not answer | The internet address of this computer has changed. Add the new one under Network Access in Atlas |
| The database refuses the user name or the password | Run `Install-Backup.ps1` again with the right address |
| Docker does not have the program any more | Run `Install-Backup.ps1` again |
| `LOOK AT THIS: Only 4 people…` | There is less than the day before. If you deleted an account, all is well. Otherwise keep the older backups and find out why |
| `LOOK AT THIS: Ledger…` | A ledger breaks a rule of the app. The backup is kept with `-problem` in its name. After an update of the server, run `Install-Backup.ps1` again first |

If it was only the internet, it works again within an hour, and an email says so.

## How it works

```
Windows, every hour from 21:00     Run-Backup.ps1: stop if there is one since 21:00, start Docker if needed
        │
  container, in memory only        1. mongodump with the user that may only read
        │                          2. encrypt with age, before anything is written to the disk
        │                          3. open that file again and restore it into an empty database
        │                          4. check every ledger with the app's own rules
        │
  C:\MoneyManagerBackups  →  copy to the cloud folder  →  tell healthchecks.io "it worked", and nothing else
```

- **The file on the disk is what gets checked,** not the data on its way there. For that it is encrypted for two keys: yours, and one that is made for this backup, only exists in memory and is lost when the container ends.
- **What is checked:** every ledger is read the way the server reads it and goes through `validateLedger`. Its counters have to match its entries, and its person has to exist. If somebody saved in the middle of the copy, it does not match, and it is copied again, up to three times.
- **After a restore, every ledger has a new id.** Otherwise a phone that saved after the backup could believe it is up to date. This way it reads everything again.
- **The address of the database** is in `settings.json`, scrambled by Windows for your account on this computer. Anywhere else the file is useless. It is not in the project, because the project may be in OneDrive.
- **The daily run uses copies** in `C:\MoneyManagerBackups\program`, so it does not matter what is being changed here.

| File | What it does |
| --- | --- |
| `Install-Backup.ps1` | Sets everything up. Can be repeated |
| `Run-Backup.ps1` | One backup, started by Windows |
| `Restore.ps1` | Opens one, into Docker for practising or into an empty database elsewhere |
| `Shared.ps1` | What these three share |
| `Dockerfile`, `docker-compose.backup.yml` | The container and what it may do |
| `backup.js`, `restore.js` | What happens inside it |
| `check.js`, `files.js`, `renew.js`, `tools.js` | The checks, what is kept, new ids, and the tools of MongoDB and age |
| `backup.test.js` | Tests of the rules. `npm.cmd test` in `Backend` runs them too |

`live.js` has nothing to do with backups. It asks a server a few harmless questions, see [DEPLOY.md](../DEPLOY.md#from-a-change-to-the-real-server).
