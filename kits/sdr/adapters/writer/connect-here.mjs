// === CONNECT A MODEL TO WRITE THE COPY HERE (optional) ===
// 1. Replace the throw below. 2. In config/adapters.json set "writer": "connect-here". 3. Run: node --test
// Must return: write({ contact, account, step, stepNumber, rep }) -> { subject, body }
// Give the model only the fields it needs. The first message must contain account.signal word for word, and every
// message must contain the postal address, the sales line and the opt-out line.
// Every other sentence has to be an approved line from config/copy-bar.json. Anything else is held, whatever it says.
// So a model may choose and order lines. A new sentence needs a person's yes first. A person still reads every message.
import { InputError } from "../../src/files.mjs";
export default ctx => ({ async write(input) { throw new InputError("adapters/writer/connect-here.mjs has not been written yet."); } });
