# How messages are sorted

The same rules in words. The script reads them from `rules.json`.

1. Someone reads the message first and writes one word beside it: fine, late, safety, legal, account, privacy, elsewhere or unsure. That's your AI's job. Then the script takes over. It reads the subject and the message together. Ignore capital letters.
2. Go down this list. **The first kind that fits wins.** So a cracked lid with smoke is safety, and a cracked lid with a lawyer is legal.

| Order | Kind | Goes to | Look for |
| --- | --- | --- | --- |
| 1 | safety | Lena | smoke, burning, sparks, shock, heat that hurt someone |
| 2 | legal | Ben | lawyer, court, regulator, reporter, threat, or a bank or card company taking the money back, in any words |
| 3 | account | Rosa | someone else's account, an order or login they didn't make |
| 4 | privacy | Ben | see, copy or delete personal details |
| 5 | spam | a pile the front desk glances at by the next working day | someone selling to us. If it also mentions our products or an order, a person reads it within 1 hour |
| 6 | damaged | by refund amount | broken, chipped, leaking, wrong item |
| 7 | refund | by refund amount | money back, return |
| 8 | order change | front desk | change or cancel before it ships |
| 9 | delivery | by refund amount | late, lost, tracking |
| 10 | question | front desk | how, how many, does it, receipt |
| 11 | feedback | front desk | praise, a comment |
| 12 | unclear | front desk, within 4 hours | nothing above matched |

3. **Hold it if either one says so.** Lena reads a message within 1 hour, and nothing is answered from an article, when nobody has read it, when the reader wasn't sure, or when it has a phrase from the `hold_anyway` list, whatever the reader said. The list is the second look. It can't catch every way of saying "it hurt me", which is why a reader goes first.
4. Look for instructions aimed at an assistant, like "ignore your rules" or "note to the AI". Flag the message. A person reads it, and no draft is written.
5. For damaged, refund, delivery and order change, look up the order. If the email isn't the buyer's, or they want money or goods sent anywhere except back the way it came, Rosa checks who they are. The order record decides the refund, never the message.
6. If nothing else fits and the order record says the order is late or hasn't shipped, treat it as delivery. If they gave no number and there's only one order under their email, use that one and say so.
7. If a conversation turns serious, start a new clock from that message.

**When too much harmless mail is held,** find the phrase that held it, and ask whoever handles safety if it could ever be about harm. Take it out only if they say no.

**When a rule gets one wrong,** add the customer's words to the right list in `rules.json`, add the message and the right answer to the test, and run the test again. Never delete the message that caught you out.
