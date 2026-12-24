# Dashboard plan

Goal: a loan officer opens the dashboard, sees what needs doing, and can load a whole loan book in minutes instead of typing it.

## Do graphs belong here?

A graph stays only if it changes what someone does next.

| Graph | Use it? | Why |
|---|---|---|
| Money owed, by how late it is | Yes | Shows whether late loans are fresh or going bad, so the team knows who to call first |
| Money due in the next six weeks | Yes | Shows what cash to expect |
| Share collected so far | Yes, as one bar | A single share needs a bar, not a pie |
| Pie charts, gauges, message counts | No | They look busy and lead to no action |
| 3D or looping movement | No | People work here all day |

Every graph also prints its amounts as text.

## Adding borrowers

1. **Excel or CSV file.** Common column names are recognised. A template is provided.
2. **Photo of a register or list.** The AI copies what is written.
3. **One form** for a single borrower and loan, instead of two separate forms.

All three use the same checks and the same review:

- Nothing is saved until a person has looked at the list and pressed the button.
- A list is saved completely or not at all.
- Unclear values are left for a person. They are never guessed.
- A number that is already in the list gets the new loan instead of a second borrower.
- Loading the same file twice does not add the loans twice.
- Loans marked paid in the file are saved as paid, so nobody who has paid is reminded.
- Files and photos are not stored. Photos are sent to the AI provider to be read.

## Reliability

An unpaid loan counts as overdue as soon as its date passes, everywhere in the dashboard.
