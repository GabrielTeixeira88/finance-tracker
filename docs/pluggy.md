# Syncing with Pluggy

The app can bring in your bank transactions through [Pluggy](https://pluggy.ai), a Brazilian
open finance service. This is optional: without it, you import bank files instead.

It uses Pluggy's free path for reading your own accounts, through
[Meu Pluggy](https://meu.pluggy.ai). Pluggy allows it only for personal, non-commercial use,
with up to five connections. See decision 16 in [decisions.md](decisions.md) for how the app
handles it.

## What goes where

- Your bank passwords go only to Meu Pluggy, never to this app.
- Pluggy's client id and secret stay in a `.env` file on your computer. The server reads them;
  they are never saved in the database, shown in the browser or written to the logs.
- Transactions pass through Pluggy's servers on their way to the app. What the app keeps stays
  on your computer, like everything else it stores.

## Setting it up

1. **Connect your banks at Meu Pluggy.** Create an account at
   [meu.pluggy.ai](https://meu.pluggy.ai) and authorize each bank you want to sync.
2. **Create an application.** Sign in to the
   [Pluggy dashboard](https://dashboard.pluggy.ai) with the same account and create an
   application.
3. **Connect Meu Pluggy to the application.** In the application, open **Demo** and choose
   **Connect Account**. Pick **MeuPluggy** (not your bank) and sign in with your Meu Pluggy
   account. When it finishes, open the connection under **Connected Items** and copy its
   **item id**.
4. **Copy the credentials.** Copy the application's **client id** and generate a **client
   secret**. The secret is shown only once, and it expires after 180 days; generate a new one
   then.
5. **Give them to the server.** In the repository's root folder, copy `.env.example` to `.env`
   and fill in `PLUGGY_CLIENT_ID` and `PLUGGY_CLIENT_SECRET`. Git ignores `.env`. Restart the
   server: it says `Pluggy sync: on` when it starts.
6. **Add the connection in the app.** In **Configurações** (**Settings**), open
   **Conexões** (**Connections**), paste the
   item id and choose **Adicionar** (**Add**). The app lists the connection's accounts: for each
   one you want to sync, choose the account its transactions go into under **Lançar em**
   (**Record in**).
7. **Sync.** In **Movimentações** (**Transactions**), open **Importar** (**Import**), choose **Pluggy** as the source, then the account and
   the days. The preview works as for a bank file: it marks what is already in the account, and
   you choose what to import. Purchases still pending start unmarked, since their amount can
   change.

## Good to know

- Meu Pluggy refreshes your data once a day. Syncing more often doesn't bring anything newer.
- The authorization you give Meu Pluggy lasts one year. When it ends, the connection reports
  an error: repeat step 3 to renew it.
- Purchases in another currency come in at their amount in reais. If Pluggy doesn't have it yet,
  the preview says how many were left out: sync those days again later.
- Credit card purchases on the open bill are pending until the bill closes. They show up marked
  as pending and start unchosen, because their amount can still change. If you import one and its
  amount changes, the next sync of those days offers the new amount.
