# Synthetic Pluggy answers

Invented answers in the shape of Pluggy's API, for tests. Every id, name, number and amount is
made up. Fields the app does not read are left out, except a few that show they are ignored.

- `item.json`: a connection made through Meu Pluggy.
- `accounts.json`: a checking account and a credit card.
- `transactions-checking-1.json` and `-2.json`: two pages of checking account transactions,
  linked by the `next` cursor.
- `transactions-card.json`: card transactions, with Pluggy's sign: charges positive, the bill
  payment negative. One purchase is in dollars, with its amount in reais too.
