# When everything is gone

Print this page and keep it with the key. Take your time: a restore never writes over anything that is still there.

## What you need

- **The key** of the backups, which begins with `AGE-SECRET-KEY-1`. It is in your password manager and on paper.
- **A backup:** the newest `moneymanager-….archive.gz.age` in `C:\MoneyManagerBackups`, or in the folder `MoneyManagerBackups` of your cloud, such as [drive.google.com](https://drive.google.com). If the newest one already has the damage in it, take an older one. Avoid those with `-problem` in the name if there is another.
- **To sign in** to Atlas, Render and GitHub.
- **A computer** with [Git](https://git-scm.com) and [Docker Desktop](https://www.docker.com/products/docker-desktop/).

## Step by step

1. **Stop the server,** so that nobody saves something that is lost afterwards: Render → the service → Settings → **Suspend**.
2. **If somebody else got in,** first change the passwords of Atlas, Render and GitHub, and delete the old database users in Atlas.
3. **Get the project,** if this is a new computer. Open PowerShell:

   ```powershell
   git clone https://github.com/somanatha-dev/MoneyManager.git
   ```

   Then go into the new folder with `cd MoneyManager`.

4. **Make an empty place.** If the cluster in Atlas still exists, a new name is enough, such as `money_2`. Otherwise make a new free cluster. In **Database Access**, add a user for the server with the roles `readWrite` and `dbAdmin` on this new name. In **Network Access**, allow `0.0.0.0/0`, because Render has no fixed address.
5. **Restore.** It asks for the address of the new database, with the new name between the last `/` and the `?`, and for the key:

   ```powershell
   powershell -ExecutionPolicy Bypass -File ops\Restore.ps1 -Elsewhere -File "C:\path\to\the\backup.archive.gz.age"
   ```

   It says how many people, ledgers and entries there are. Compare them with `backup.log`, if you still have it.

6. **Use it.** Render → the service → Environment: put the new address into `MONGODB_URI`, then start the service again (**Resume**). If the service is gone too, [DEPLOY.md](../DEPLOY.md) lists every setting.
7. **Check it.** `/api/v1/health/ready` must say `{"ready":true}`. Sign in, and look at Home, Plan and Reports.
8. **Tell everyone** from which day the records are. Whatever was entered later has to be entered again. Phones and browsers notice by themselves that they have to read everything again, and changes that were still waiting on a phone are sent.
9. **Set up the backups again** with `Install-Backup.ps1`, because the address is a new one.

**Whoever deleted their account after that backup was made is there again.** Compare **People** in the super admin page with what you remember, and delete them once more.

Delete the old database only when everything has worked for a few weeks.

## Practising

Do this once after setting up, and every few months. It uses the database in Docker on this computer, never the real one.

1. In the main folder of the project:

   ```powershell
   powershell -ExecutionPolicy Bypass -File ops\Restore.ps1
   ```

2. It asks for the key, restores the newest backup and opens it in the browser. Sign in as yourself, and compare Home, Plan and Reports with the real app.
3. Press Enter in the window. That stops it and deletes the records from this computer again. If the window was closed too early, the same command with `-Forget` at the end does it.

The records of the others are in there too. Only ever sign in with your own account.

| Day | Which backup | How long | What it showed |
| --- | --- | --- | --- |
| 30 December 2026 | Made-up records of 3 people, 20,082 entries | 5 seconds | Every record, index and rule the same as before. Signing in worked |
| 30 December 2026 | The first real one: 3 people, 1 ledger, 5 entries | A few seconds | Home, Plan and Reports the same as in the real app |
| | | | |

## Without this project

A backup is an ordinary file of `mongodump`, encrypted with [age](https://github.com/FiloSottile/age). With age and the [MongoDB Database Tools](https://www.mongodb.com/try/download/database-tools) it can be opened anywhere. `key.txt` holds the key and has to be deleted afterwards, and so does `backup.gz`, which anyone could read:

```
age --decrypt --identity key.txt --output backup.gz moneymanager-….archive.gz.age
mongorestore --uri "ADDRESS WITHOUT THE NAME" --archive=backup.gz --gzip --nsFrom '$db$.$collection$' --nsTo 'money_2.$collection$'
```

Afterwards everyone should sign out and in again once, because this way does not give the ledgers new ids.

## Your emergency kit

These belong into your password manager and on paper, not only on this computer:

- [ ] The key of the backups
- [ ] The recovery codes of GitHub, Atlas, Render, Expo, Brevo, GoDaddy, healthchecks.io, cron-job.org, the cloud with the backups and your mailbox
- [ ] Which email address belongs to which of these accounts
- [ ] A copy of the key that signs the Android app. Without it, nobody can ever update the app they have. In `Frontend-Mobile`, `npx.cmd eas-cli@latest credentials` downloads two files: `credentials.json` with the passwords, whose text belongs into the password manager, and the key itself (`.jks`), which belongs into the cloud folder. Then delete both from the project
- [ ] This page, printed
