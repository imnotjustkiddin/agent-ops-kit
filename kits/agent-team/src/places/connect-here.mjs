// CONNECT YOUR OWN PLACE HERE. A place is somewhere finished work goes: a website, a shared folder, a shop system.
// Copy src/places/sample.mjs, keep the same functions and change what is inside them. Then set "places" in team.json to this file's name.
//
//   name            what cards and messages call it
//   owns(file)      true if this place looks after that file
//   read(file)      the saved copy, or null
//   live(file)      what the public sees, or null. Read it the way a customer would: fetch the page, never your own saved copy.
//                   Give it back in the same form as read() does. The two are compared line by line, so a half-empty page isn't called done
//   all()           every file the planner may see, as { name: text }
//   all_live()      the same for the live copy
//   save(files)     put { name: text } in the saved copy. null means delete. Throw PlaceError("login", ...) when it asks for a login
//   publish()       make the saved copy live, and wait until it is
//   unpublished()   names of files that publish() would change for customers right now. publish() often sends everything that is saved,
//                   so this is how the crew notices somebody's unfinished edit before it sends it
//   health()        a list of what is broken on the live copy. Empty means fine
//   login           what to tell a person when a login is needed
//
// Give this code an account that can change this one place and nothing else. No billing, no user list, no other sites.
import { InputError } from "../files.mjs";
export function open() { throw new InputError('src/places/connect-here.mjs isn\'t filled in yet. Open it and follow the notes at the top, or set "places" back to "sample" in team.json.'); }
