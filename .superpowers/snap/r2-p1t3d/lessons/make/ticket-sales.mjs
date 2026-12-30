// Makes lessons/ticket-sales.json. Change the lesson here and run `node lessons/make/ticket-sales.mjs`: a test holds the file to it.
// The parts stand in the order of the lesson. `answers` has the numbers of the lines that "Put this on my board" takes along. How one is written is in .claude/skills/bob-write-lesson/SKILL.md.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** A piece with its middle at (x, y). `later` is the hard part that settles what is still wrong with it. */
const piece = (key, entry, name, x, y, details, later) => ({ key, entry, name, x, y, ...(details && { details }), ...(later && { later }) });
/** An arrow. For a `later` one nobody waits. */
const joint = (from, to, says, later) => ({ from, to, says, ...(later && { later: true }) });
const draw = (pieces, joints, breaks) => ({ pieces, joints, ...(breaks && { breaks }) });

/** The day on which the pages were read. A page that is read again gets a day of its own. */
const READ = "2026-12-28";
const PG = "https://www.postgresql.org/docs/current/";
const source = (says, page) => ({ says, page, read: READ });

// --- Chapter 5: one purchase ------------------------------------------------------------------------------------------------
// The keys are those of the later drawings: on the learner's board Ana becomes the buyer, and what we build the first service of it.
const flow = {
  is: "flow", title: "From the event to the ticket",
  sketch: draw(
    [piece("buyer", "user", "Ana", 0, 0), piece("booking", "service", "What we build", 400, 0), piece("pay", "external-service", "Payment company", 400, 230)],
    [joint("buyer", "booking", "look, take, order"), joint("booking", "pay", "order 7"), joint("buyer", "pay", "card number"), joint("pay", "booking", "paid"), joint("booking", "buyer", "ticket, by mail")],
  ),
  path: [
    { from: "buyer", to: "booking", says: "Ana opens event 12. We read the event and its seats, and write nothing." },
    { from: "buyer", to: "booking", says: "Ana takes seat 4. We write hold 31, and answer \"yours\"." },
    { from: "buyer", to: "booking", says: "Ana presses \"Pay\". We write order 7, and the number of the hold in it." },
    { from: "booking", to: "pay", says: "\"Order 7 costs 80 euros.\" The company answers with the address of its page, and we send Ana there." },
    { from: "buyer", to: "pay", says: "Ana types the card number on that page. Nothing of it comes to us." },
    { from: "pay", to: "booking", says: "\"Order 7 is paid.\" We write the number of the payment beside the order. Now seat 4 is sold." },
    { from: "booking", to: "buyer", says: "We make the ticket, and send it by mail." },
  ],
};

// --- Chapter 6: the steps of the first drawing -------------------------------------------------------------------------------
const see = { id: "see", title: "See an event", grows: { add: [piece("buyer", "user", "Buyer", 0, 0), piece("booking", "service", "Booking service", 380, -60), piece("db", "postgresql", "Tickets", 660, 10, ["events", "seats"])], join: [joint("buyer", "booking", "show event 12"), joint("booking", "db", "read event")] },
  isNew: "The buyer, one service, and one database.", why: "Somebody wants to know who plays, where, and on which day.",
  breaks: "Ana has to know the number of the event. Nobody can find one by its name.",
  path: [{ from: "buyer", to: "booking", says: "Ana opens event 12." }, { from: "booking", to: "db", says: "The service reads one row, and sends it back." }], meets: [], cards: [] };
const find = { id: "find", title: "Find one", grows: {},
  isNew: "No new part. The database gets an index of the words in names and places.", why: "Ana types \"jazz Lisbon\" and wants an answer in half a second. 100,000 events with an assumed 1 KB each are 100 MB. That fits into the memory of one machine. So an index in the database is enough.",
  breaks: "Ana can look at everything, and buy nothing.",
  path: [{ from: "buyer", to: "booking", says: "\"jazz Lisbon\"" }, { from: "booking", to: "db", says: "The index knows which events have both words. No other row is read." }], meets: ["find"], cards: ["search"] };
const take = { id: "take", title: "Take a seat", grows: { change: [{ key: "db", later: "one-owner" }], part: [{ from: "buyer", to: "booking" }, { from: "booking", to: "db" }], join: [joint("buyer", "booking", "take seat 4"), joint("booking", "db", "free? write")] },
  isNew: "No new part, but a new question on both arrows: \"take seat 4\".", why: "A buyer chooses a seat. The service looks whether it is free, and writes a hold beside it: a number, and the name. For now it has no end.",
  breaks: "What if two people choose the same seat? Mark it \"later\": chapter 8 begins with it.",
  path: [{ from: "buyer", to: "booking", says: "Ana's page asks for the seats of event 12. For now they come straight from the database." }, { from: "buyer", to: "booking", says: "Ana presses seat 4." }, { from: "booking", to: "db", says: "Is it free? Yes. Then write \"hold 31, Ana\"." }], meets: [], cards: [] };
const pay = { id: "pay", title: "Pay", grows: { add: [piece("pay", "external-service", "Payment company", 130, 70, undefined, "hold")], change: [{ key: "db", details: ["events", "seats", "orders"] }], join: [joint("booking", "pay", "order 7"), joint("pay", "booking", "paid"), joint("booking", "buyer", "ticket, by mail")] },
  isNew: "A payment company, and its news back to us.", why: "Ana types the card number on the company's page, so we never see it. The company then calls our service: \"Order 7 is paid.\"",
  breaks: "Ana waits while the service makes the ticket and sends the mail. If it stops in between, Ana has paid and gets nothing. And what if Ana never pays at all? Mark that \"later\".",
  path: [{ from: "booking", to: "pay", says: "\"Order 7 costs 80 euros.\" The company answers with the address of a page. Ana pays there." }, { from: "pay", to: "booking", says: "\"Order 7 is paid.\" This comes from the company, and not from Ana's page: Ana may have closed it." }, { from: "booking", to: "db", says: "The order becomes a booking, with the number of the payment beside it." }, { from: "booking", to: "buyer", says: "The service makes the ticket and sends it by mail. Only then does Ana's page say \"Done\"." }], meets: [], cards: [] };

// --- Chapter 7: what stops ---------------------------------------------------------------------------------------------------
const news = { id: "news", title: "News of a sale", grows: { add: [piece("queue", "queue", "Sales to tell", 500, 210), piece("worker", "worker", "Ticket worker", 0, 210, ["ticket, then mail", "notes in Tickets"])], part: [{ from: "booking", to: "buyer" }], join: [joint("db", "queue", "saved news", true), joint("queue", "worker", "next sale", true), joint("worker", "buyer", "ticket, by mail", true)] },
  isNew: "A queue, which is a line where messages wait. And a worker: a program that takes one after the other, makes the ticket and sends the mail.", why: "Nobody should wait for a mail. And when the mail service is down, the sale has to count all the same. So the news is saved together with the sale, and sent on later.",
  breaks: "There is one server and one database. When one of them stops, nothing is sold.",
  path: [{ from: "booking", to: "db", says: "In one transaction, which means both or none: seat 4 is sold, and a line \"tell about order 7\"." }, { from: "db", to: "queue", says: "A program too small to be drawn carries such lines to the queue, and tries again until it works." }, { from: "queue", to: "worker", says: "The worker takes the next line, and makes the ticket." }, { from: "worker", to: "buyer", says: "It sends the ticket by mail, through a mail service that is not drawn here." }, { from: "queue", to: "worker", says: "It notes \"mail sent\" in the database. If a line comes twice, it sees the note and does nothing. If it stops between the mail and the note, Ana gets the mail twice. That does no harm: it is the same ticket." }], meets: [], cards: ["news"] };
const goes = { id: "goes", title: "It goes on", grows: { add: [piece("balancer", "load-balancer", "Load balancer", 210, -110), piece("spare", "postgresql", "Second database", 660, -190)], part: [{ from: "buyer", to: "booking" }, { from: "pay", to: "booking" }], join: [joint("buyer", "balancer", "take seat 4"), joint("pay", "balancer", "paid"), joint("balancer", "booking", "to one that works"), joint("db", "spare", "each change")] },
  isNew: "A load balancer, which hands each request to a server that works, and the news of the payment company as well. Behind it stand several equal servers. And a second database, in another building.", why: "A server that stops is left out, and the others go on. The second database has every sale, because Ana reads \"yours\" only when both have written it.",
  breaks: "Now sales wait when the second database stops, because both have to write.",
  path: [{ from: "buyer", to: "balancer", says: "Ana takes seat 4." }, { from: "balancer", to: "booking", says: "It goes to a server that answers. The servers keep nothing themselves, so any of them will do." }, { from: "db", to: "spare", says: "Each change is in both before Ana reads \"yours\". If the first stops, the second takes over." }], meets: [], cards: ["services"] };

// --- Chapter 8 ---------------------------------------------------------------------------------------------------------------
// Pieces that the drawings of the hard parts share.
const anaBen = [piece("ana", "user", "Ana", 0, 0), piece("ben", "user", "Ben", 0, 180)];
const service = (name = "Booking service", details, x = 280, y = 90) => piece("booking", "service", name, x, y, details);
const seatsDb = (name = "Seats", details, x = 640, y = 90) => piece("seats", "postgresql", name, x, y, details);

// --- Hard part 1 -----------------------------------------------------------------------------------------------------------
const oneOwner = {
  id: "one-owner", title: "One seat, one owner",
  story: ["Ana and Ben both see that seat 4 is free. They press \"Take\" at nearly the same moment.", "Both read \"It is yours\". On the evening of the show, two people stand at the same chair."],
  yourTurn: "How would you make sure that only one of them gets seat 4?",
  sum: { title: "How often do two people meet at one seat?", lines: [
    { says: "We serve 500 people each second. Assume that each tries for one of the 1,000 best seats. Tries for one seat each second", work: "500 / 1000", is: 0.5, unit: "tries" },
    { says: "Assume 0.04 seconds between looking and writing. How many others try for the same seat in that gap", work: "0.5 * 0.04", is: 0.02, unit: "tries" },
    { says: "Seats with two owners, among the 1,000 best", work: "1000 * 0.02", is: 20, unit: "seats" },
  ], settles: "Up to about 20 quarrels at the door, for one concert. That is no rare accident. The gap between looking and writing has to be closed." },
  ways: [
    { id: "look-write", name: "Look, then write", mark: "weak",
      sketch: draw([...anaBen, service(), seatsDb()], [joint("ana", "booking", "take seat 4"), joint("ben", "booking", "take seat 4"), joint("booking", "seats", "1 free? 2 write")], ["seats"]),
      how: "The service reads the seat. If it is free, the service writes the buyer's name beside it.",
      costs: "Ben can look before Ana's name is written. Both see a free seat, both write, and both are told yes. The second name wipes out the first.",
      rightWhen: "Only one person can ever change the thing, such as their own profile name." },
    { id: "lock", name: "Lock the row first", mark: "good",
      sketch: draw([...anaBen, service(), seatsDb()], [joint("ana", "booking", "take seat 4"), joint("ben", "booking", "take seat 4"), joint("booking", "seats", "lock, look, write")]),
      how: "The service locks the row of seat 4, reads it, writes the name and ends the transaction. Ben's request waits at the lock. Then it reads Ana's name.",
      costs: "More trips to the database, and others wait. A slow server keeps the lock longer. So the lock must not stay while a person thinks or pays.",
      rightWhen: "Your code has to check several things before it writes. Always lock them in the same order. Otherwise two buyers can wait for each other, which is a deadlock. PostgreSQL notices it, and stops one of them with an error." },
    { id: "one-write", name: "One write with a condition", mark: "strong",
      sketch: draw([...anaBen, service(), seatsDb()], [joint("ana", "booking", "take seat 4"), joint("ben", "booking", "take seat 4"), joint("booking", "seats", "write if it is free")]),
      how: "Looking and taking are one step: \"Make Ana the owner of seat 4 if it has no owner.\" The database answers how many rows it changed. 1 means yours. 0 means taken.",
      costs: "The whole rule has to fit into the condition of one write. And whoever gets 0 has to choose again.",
      rightWhen: "One thing gets one owner, as here." },
  ],
  presses: [{ button: "Freeze the buyer's program", asks: "Ana has the seat. Then Ana's program stops. What still works, and what does not?",
    sketch: draw([...anaBen, service(), seatsDb()], [joint("ana", "booking", "silence"), joint("ben", "booking", "take seat 4"), joint("booking", "seats", "write if it is free")], ["ana"]),
    works: ["Seat 4 has one owner. Ben is told no.", "All other seats can be sold. No lock stays behind."],
    fails: ["Seat 4 stays Ana's, although Ana may never pay. Nothing gives it back yet."] }],
  model: "two-at-once",
  theory: "When the result depends on who comes first, it is a race condition. Here the gap lies between checking and acting. An atomic conditional write closes it: check and change are one step, and nobody gets in between.",
  remember: "Don't ask and then take. Take, and see if you got it.",
  again: ["Ride matching: two riders must not get the same driver.", "Local delivery: two buyers want the last bottle of milk."],
  interview: "I chose one conditional write over look-then-write because nobody can get between the check and the change. I'd switch to a row lock if my code had to check several things before it writes.",
  step: { id: "one-owner", title: "One owner", grows: { settles: ["one-owner"], part: [{ from: "booking", to: "db" }], join: [joint("booking", "db", "write if free")] },
    isNew: "No new part. The database now writes the name only if the seat is free.", why: "\"Never sold twice\" was broken. At one large sale, up to about 20 seats got two owners.",
    breaks: "A seat that is taken stays taken for ever, even if nobody pays for it.",
    path: [{ from: "buyer", to: "balancer", says: "Ana asks for seat 4." }, { from: "balancer", to: "booking", says: "One of the servers gets it." }, { from: "booking", to: "db", says: "\"Ana's, if it is free.\" One row changed, so Ana has it. Ben's try changes no row." }], meets: ["one-owner"], cards: ["store"] },
};

// --- Hard part 2 -----------------------------------------------------------------------------------------------------------
const holdRow = [piece("ana", "user", "Ana", 0, 90), service("Booking service", undefined, 280, 90)];
const hold = {
  id: "hold", title: "A hold that ends",
  story: ["Ana takes seat 4, goes to find a bank card, and falls asleep on the sofa.", "Ben would pay at once. But for Ben, seat 4 is taken: today, tomorrow, and on the evening of the show. The chair stays empty."],
  yourTurn: "Ana may keep the seat for 8 minutes. How does it become free after that, even when servers restart?",
  sum: { title: "What do forgotten seats cost?", lines: [
    { says: "50,000 seats are taken. Assume that one buyer in five does not pay. Seats left behind", work: "50000 * 0.2", is: 10000, unit: "seats" },
    { says: "At an assumed 80 euros for a seat", work: "10000 * 80", is: 800000, unit: "euros" },
  ], settles: "Without an end to each hold, a fifth of the hall stays empty. So the end is part of the design, and not a detail." },
  ways: [
    { id: "timer", name: "A timer in the server", mark: "weak",
      sketch: draw([...holdRow, seatsDb("Seats", ["seat, owner"])], [joint("ana", "booking", "take seat 4"), joint("booking", "seats", "free it in 8 min")], ["booking"]),
      how: "The server that took the order starts a clock in its own memory. After 8 minutes it makes the seat free.",
      costs: "The clock is gone when that server restarts, for example for a new version. Then nobody frees the seat.",
      rightWhen: "It does not matter if the thing never happens, such as closing a hint on the screen." },
    { id: "job", name: "A job that clears up", mark: "good",
      sketch: draw([...holdRow, seatsDb("Seats", ["seat, owner, until"]), piece("job", "scheduled-job", "Every minute", 640, 270)], [joint("ana", "booking", "take seat 4"), joint("booking", "seats", "until 10:08"), joint("job", "seats", "free what is over")]),
      how: "An end time stands beside the seat. Once a minute a job looks for holds that are over, and frees them.",
      costs: "A seat comes back up to a minute late. When the job stops, no seat comes back at all, and nobody may notice.",
      rightWhen: "A minute more or less does not matter, or something must really be done at the end, such as sending a mail." },
    { id: "judge", name: "The next write judges", mark: "strong",
      sketch: draw([...holdRow, seatsDb("Seats", ["seat, owner, until"])], [joint("ana", "booking", "take seat 4"), joint("booking", "seats", "free or over? mine")]),
      how: "The end time stands beside the seat. Whoever wants the seat writes: \"Mine, if it is not sold, and has no owner or its time is over.\" The database's clock decides. Nothing has to run for the seat to come back.",
      costs: "Every place that reads seats has to look at the time as well. And the last write, \"sold\", must check that the seat is not sold yet, and still has Ana's hold. The time may be over by then: if nobody else took the seat, Ana still gets it.",
      rightWhen: "It is enough that the thing is free when somebody asks for it, as here." },
  ],
  presses: [
    { button: "Let the hold run out while the program sleeps", asks: "Ana pays in the last second. The service sleeps for ten seconds before it writes \"sold\". Meanwhile the hold ends, and Ben takes the seat. Then the service wakes up. Who gets seat 4?",
      sketch: draw([...anaBen, service(), seatsDb("Seats", ["seat 4, Ben, 10:16"])], [joint("ana", "booking", "paid, too late"), joint("ben", "booking", "take seat 4"), joint("booking", "seats", "if still Ana's")], ["ana"]),
      works: ["Ben keeps the seat. \"Sold, if it is not sold yet and still has hold 31\" changes no row.", "The service sees the 0, so it knows that Ana has paid for nothing. It saves a line: \"Send the money back.\"", "The same write helps if a second payment ever comes for order 7. The seat is sold already, so that money goes back, and Ana keeps the seat."],
      fails: ["Ana's money has moved, and there is no seat. Ana has to be told so at once."] },
    { button: "Send a false \"paid\"", asks: "Mallory finds the address where the payment company reports. Mallory sends: \"Order 7 is paid.\" Does Mallory get a ticket?",
      sketch: draw([piece("pay", "external-service", "Payment company", 0, 0), piece("mallory", "user", "Mallory", 0, 180), service(), seatsDb("Orders", ["order, payment"])], [joint("pay", "booking", "signed: paid"), joint("mallory", "booking", "paid!"), joint("booking", "seats", "payment, once")], ["mallory"]),
      works: ["The payment company signs its news. Mallory's has no right signature, so the service throws it away.", "The true news may come twice, even at the same moment. The number of the payment is written first, and may stand there only once. So the second waits for the first, finds the number, and stops."],
      fails: ["Without that check, anybody who knows the address could get tickets for nothing."] },
    { button: "Lose the news of a payment", asks: "Ana has paid. But the news \"order 7 is paid\" never arrives. What happens at the end of the 8 minutes?",
      sketch: draw([piece("pay", "external-service", "Payment company", 0, 0), service("Booking service", undefined, 380, 0), piece("job", "scheduled-job", "Money job", 0, 200, ["every minute"]), seatsDb("Orders", ["order 7, waiting"], 380, 200)], [joint("pay", "booking", "nothing"), joint("job", "pay", "order 7 paid?"), joint("job", "seats", "who still waits?")]),
      works: ["Every minute a job asks the company about each order that still waits. A yes counts like the news: Ana gets the seat, or the money back if Ben has it by now.", "It goes on asking after the hold is over, until the answer is \"paid\" or \"closed\". Closed means that nobody can pay on that page any more."],
      fails: ["If the job stands still, Ana has paid, and has neither a ticket nor the money. So an alarm rings when an order waits too long."] },
  ],
  theory: "A right that ends by itself is called a lease. It needs no goodbye from the one who holds it. But whoever held it must check, with the last write, that it is still theirs.",
  remember: "A lock waits for a goodbye. A lease ends without one.",
  again: ["Ride matching: a driver has some seconds to accept, and then the next one is asked.", "Web crawler: a page that a stopped worker had taken goes to another worker."],
  interview: "I chose an end time, and let the next write judge it. I did not choose a cleaning job, because the seat comes back without one. Only the money has a job, which asks about orders that still wait.",
  step: { id: "hold", title: "A hold that ends", grows: { settles: ["hold"], add: [piece("job", "scheduled-job", "Money job", 430, 60, ["every minute", "works on Tickets"])], part: [{ from: "booking", to: "db" }], join: [joint("booking", "db", "if free or over"), joint("job", "pay", "paid? or: money back")] },
    isNew: "An end time beside each seat. And a job that looks after the money.", why: "Without an end, a fifth of the seats would stay with people who never pay. The seat comes back without any job. The money needs one, because the news of a payment can get lost.",
    breaks: "It is ten o'clock, the sale opens, and a million people come at once.",
    path: [{ from: "booking", to: "db", says: "\"Seat 4 has hold 31, for Ana, until 10:08, if it is not sold, and it is free or its time is over.\"" }, { from: "pay", to: "balancer", says: "\"Order 7 is paid\", with a signature." }, { from: "booking", to: "db", says: "In one transaction, first write the number of the payment. It may stand there only once. Is it there already? Then stop: this news was dealt with." }, { from: "booking", to: "db", says: "If not: \"Sold, if seat 4 is not sold yet and still has hold 31.\" A row changed? Then order 7 is paid. None? Then write a line beside the payment: \"Send the money back.\" Either way, order 7 no longer waits." }, { from: "job", to: "pay", says: "\"Is order 7 paid?\" The job asks this about each order that still waits, also after its hold is over. A yes goes through steps 3 and 4, like the news." }, { from: "job", to: "pay", says: "\"Send the money back.\" The job reads the saved line, and sends it under the same number each time, so a second try does not pay twice. The company may forget that number after a day. So a later try first asks whether the money went back. Once the company says that it is done, the job notes it, and sends it no more." }],
    meets: ["time-to-pay", "paid"], cards: ["hold-place", "hold-end"] },
};

// --- Hard part 3 -----------------------------------------------------------------------------------------------------------
const crowd = (name = "Crowd") => piece("crowd", "user", name, 0, 90);
const opening = {
  id: "opening", title: "The minute the sale opens",
  story: ["The biggest concert of the year opens at ten. At 10:00:00 a million people press the same button.", "The database can serve 500 buyers a second. Now it gets 200 times more. Everything becomes slow, and Ana, who was first, sees an error page."],
  yourTurn: "There are more people than you can serve. What do you do with the others?",
  sum: { title: "How long does the last one wait?", lines: [
    { says: "Take the stricter guess: the million comes within ten seconds, and not spread over the minute. People each second", work: "1000000 / 10", is: 100000, unit: "people" },
    { says: "How many times more than the 500 we can serve", work: "100000 / 500", is: 200, unit: "times" },
    { says: "Letting in 500 each second, until all are in", work: "1000000 / 500", is: 2000, unit: "seconds" },
    { says: "In minutes", work: "2000 / 60", is: 33.3, unit: "minutes" },
    { says: "Assume that each page that waits asks every 10 seconds how far the line is. Small requests each second", work: "1000000 / 10", is: 100000, unit: "requests" },
  ], settles: "Nobody builds 200 times more for ten seconds. So people wait, up to 33 minutes if there were seats for all. They must see their place, and whatever shows it has to answer 100,000 small requests a second." },
  ways: [
    { id: "all-in", name: "Let all in, add servers", mark: "weak",
      sketch: draw([crowd(), service("Many servers"), seatsDb()], [joint("crowd", "booking", "100,000 / s"), joint("booking", "seats", "all of them")], ["seats"]),
      how: "More copies of the service start before ten. Each takes its part of the crowd.",
      costs: "The copies all write to the same database. That is the part that cannot keep up. More servers only bring the crowd there faster.",
      rightWhen: "The work is done in the servers themselves, such as making pictures smaller." },
    { id: "refuse", name: "Refuse, and say when to return", mark: "good",
      sketch: draw([crowd(), piece("gate", "rate-limiter", "Limit", 240, 90, ["500 a second", "refuse the rest"]), service("Booking service", undefined, 470, 90), seatsDb("Seats", undefined, 740, 90)], [joint("crowd", "gate", "let me in"), joint("gate", "booking", "500"), joint("booking", "seats", "take")]),
      how: "A limit at the door lets 500 through each second. All others get a short answer: \"Full. Try again in 30 seconds.\"",
      costs: "The system stays up. But luck decides who gets in, and people press again and again. Whoever writes a program that presses faster wins.",
      rightWhen: "Programs are calling, and not people. They can wait and try again without getting angry." },
    { id: "room", name: "A waiting room", mark: "strong",
      sketch: draw([crowd(), piece("room", "service", "Waiting room", 380, 0, ["give a place", "let 500 in"]), service("Booking service", undefined, 380, 190), seatsDb("Seats", undefined, 680, 190)], [joint("crowd", "room", "get a pass"), joint("crowd", "booking", "take, with pass"), joint("booking", "seats", "take")]),
      how: "Everybody sees their place. Those who came before ten stand in a random order. Each second 500 get a signed pass, and only with it can they take a seat in this sale. It is for one person, and ends after some minutes.",
      costs: "One more part, and it has to bear the whole crowd. It can, because the answer is one number, the same for all: how far the line is. Many servers can give it from a copy in memory, and no database is asked.",
      rightWhen: "People want something scarce at the same minute, and it has to be fair." },
  ],
  presses: [{ button: "Open without the waiting room", asks: "Somebody forgets to switch it on. It is ten o'clock. What still works?",
    sketch: draw([crowd(), service(), seatsDb()], [joint("crowd", "booking", "100,000 / s"), joint("booking", "seats", "only 500 done")], ["booking", "seats"]),
    works: ["No seat is sold twice. The conditional write holds, however many come."],
    fails: ["Requests pile up, and nearly everybody gets an error or waits.", "People reload the page, which makes the pile larger.", "Other events, with a quiet sale, are down too: they use the same service and the same database."] },
    { button: "Stop the waiting room", asks: "The waiting room itself stops, three minutes after ten. What still works?",
      sketch: draw([crowd(), piece("room", "service", "Waiting room", 380, 0, ["give a place", "let 500 in"]), service("Booking service", undefined, 380, 190), seatsDb("Seats", undefined, 680, 190)], [joint("crowd", "room", "get a pass"), joint("crowd", "booking", "take, with pass"), joint("booking", "seats", "take")], ["room"]),
      works: ["Whoever is in has a pass, and goes on buying.", "No seat is sold twice."],
      fails: ["Nobody new gets in.", "The places are lost if they stood only in the memory of the room. So it writes them down, and never stands alone."] }],
  theory: "When more comes in than can be done, a line grows somewhere. Let it grow in a place that you chose, outside of the part that cannot keep up. Deciding at the door how many get in is called admission control.",
  remember: "A crowd at the counter stops the counter. A crowd at the door only waits.",
  again: ["Coding contests: everybody sends a program in the last minute.", "Ad clicks: one advert suddenly gets half of all clicks."],
  interview: "I chose a waiting room over more servers because the database is the narrow part, and people can see their place. I'd switch to a plain refusal if programs were calling and not people.",
  step: { id: "opening", title: "The opening", grows: { add: [piece("room", "service", "Waiting room", 40, -190, ["give a place", "let 500 in"])], part: [{ from: "buyer", to: "balancer" }], join: [joint("buyer", "balancer", "find, take"), joint("buyer", "room", "get a pass")] },
    isNew: "A waiting room beside the way in. Only a sale with a crowd goes through it. Looking for events goes on as before.", why: "A million people come, and 500 can be served each second. Everybody sees their place.",
    breaks: "Those who are in all look at the seat map, and load it again and again.",
    path: [{ from: "buyer", to: "room", says: "Ana gets place 7,412, and sees it move. Whoever waits loads only this small page, and no seat map." }, { from: "buyer", to: "room", says: "About 15 seconds later it is Ana's turn. Ana's page asks again, and gets a signed pass." }, { from: "buyer", to: "balancer", says: "Ana takes seat 4, and the pass goes along. The booking service checks it." }, { from: "buyer", to: "room", says: "After 100 seconds all seats are on hold. The room lets nobody in, and tells whoever asks: \"Some may come back.\" When holds end, it lets in as many people as there are free seats. Only when all are sold does it say \"sold out\"." }], meets: ["opening"], cards: ["crowd"] },
};

// --- Hard part 4 -----------------------------------------------------------------------------------------------------------
const map = {
  id: "map", title: "A seat map that is true",
  story: ["Ana sees a green seat in row 3, and presses it. \"Already taken.\" The next one: taken. After the ninth seat Ana closes the page.", "Behind the page it looks bad too: everybody loads the whole map again each second to see what is left."],
  yourTurn: "50,000 people look at the same map, and it changes 500 times a second. How does each of them see it at most 2 seconds late?",
  sum: { title: "Send the map, or what changed?", lines: [
    { says: "500 are let in each second. All 50,000 seats are on hold after", work: "50000 / 500", is: 100, unit: "seconds" },
    { says: "By then 50,000 people are in. If each loads 50,000 seats from the database every second, it reads each second", work: "50000 * 50000 / 10^9", is: 2.5, unit: "billion rows" },
    { says: "From a copy, with 1 byte for each seat, we still send out each second", work: "50000 * 50000 / 10^6", is: 2500, unit: "MB" },
    { says: "Only the 500 changes, with 10 bytes for each", work: "500 * 10 * 50000 / 10^6", is: 250, unit: "MB" },
  ], settles: "The database can't read billions of rows a second, so a copy answers. And sending only what changed takes a tenth. It is still 2 gigabits a second. That is more than one ordinary line of 1 gigabit, so several servers send it." },
  ways: [
    { id: "map-from-db", name: "Everybody asks the database", mark: "weak",
      sketch: draw([piece("people", "user", "People", 0, 90), service(), seatsDb()], [joint("people", "booking", "each second"), joint("booking", "seats", "all seats, again")], ["seats"]),
      how: "Each page asks for the map every second. The service reads all seats from the database each time.",
      costs: "The map is always new. But the database reads the same rows 50,000 times a second, and has no time left to sell.",
      rightWhen: "A few people look, such as the staff at the evening of the show." },
    { id: "map-copy", name: "A copy that is made each second", mark: "good",
      sketch: draw([piece("people", "user", "People", 0, 90), service(), seatsDb("Seats", undefined, 640, 0), piece("copy", "redis", "Seat map", 640, 190)], [joint("people", "booking", "each second"), joint("booking", "seats", "once a second"), joint("booking", "copy", "the copy")]),
      how: "Once a second one server reads the map from the database and puts it into a cache: a quick store that keeps a copy in memory. All pages are answered from there.",
      costs: "The database reads the map once a second, and not 50,000 times. But each page still loads the whole map every second, nearly all of it unchanged.",
      rightWhen: "Some thousand people look, or the map is small. It is the simplest thing that works." },
    { id: "map-changes", name: "A copy, and a line for changes", mark: "strong",
      sketch: draw([piece("people", "user", "People", 0, 0), service("Booking service", undefined, 320, 0), seatsDb("Seats", undefined, 660, 0), piece("live", "realtime-gateway", "Live line", 0, 210), piece("copy", "redis", "Seat map", 320, 210)], [joint("people", "booking", "whole map, once"), joint("booking", "seats", "once a second"), joint("booking", "copy", "new map"), joint("copy", "live", "changes"), joint("live", "people", "changes")]),
      how: "The page loads the map once. Then a line stays open, and each second it sends what changed since the last copy. Each map has a number. A page that misses one loads the whole map again.",
      costs: "50,000 open lines need memory and servers that hold them. And a line can break without a word, so the page shows how old its map is.",
      rightWhen: "Many look at the same thing, and little of it changes each time." },
  ],
  presses: [{ button: "Stop what feeds the copy", asks: "The server that makes the new copy each second stops. What does Ana see, and is a seat sold twice?",
    sketch: draw([piece("people", "user", "People", 0, 0), service("Booking service", undefined, 320, 0), seatsDb("Seats", undefined, 660, 0), piece("live", "realtime-gateway", "Live line", 0, 210), piece("copy", "redis", "Seat map", 320, 210)], [joint("people", "booking", "take a seat"), joint("booking", "seats", "take, if free"), joint("booking", "copy", "nothing"), joint("copy", "live", "old map"), joint("live", "people", "old map")], ["copy", "live"]),
    works: ["No seat is sold twice. The map only shows. The write in the database decides.", "The page says \"Map from 10:03:12\", so Ana can see that it is old."],
    fails: ["More and more green seats are gone when somebody presses them. Another server has to take over the job, and an alarm has to ring."] }],
  theory: "A copy that is a little late, and gets right again by itself, is called eventually consistent. It is good for looking. It is not good for deciding.",
  remember: "The map may be late. The sale may not.",
  again: ["Live comments: many people see the same new lines.", "Top lists: a rank may be a few seconds old."],
  interview: "I chose a copy with a line for changes over asking the database because 50,000 people look at the same seats. I'd switch to asking for the copy each second if only a few thousand looked.",
  step: { id: "map", title: "A true map", grows: { add: [piece("live", "realtime-gateway", "Live line", 290, -260), piece("cache", "redis", "Seat map", 500, -190, ["copy, 1 second old"])], join: [joint("booking", "cache", "map"), joint("cache", "live", "new"), joint("live", "buyer", "changed seats")] },
    isNew: "A copy of the seat map, and a line that stays open to each page.", why: "The copy is up to 1 second old, and its changes are sent as soon as it is made. So there is room to stay within 2 seconds.",
    breaks: "One event is still sold by one database. With two million people, the last one waits 2,000,000 / 500 = 4,000 seconds. So first measure how many buyers it can really serve. Are they too few? Then divide the seats by block of the hall.",
    path: [{ from: "buyer", to: "balancer", says: "Ana's page loads the whole map once. The server that gets the request takes it from the copy." }, { from: "booking", to: "db", says: "Once a second, one server reads the seats. A seat that is not sold, and whose hold is over, counts as free." }, { from: "booking", to: "cache", says: "It puts them into the copy." }, { from: "cache", to: "live", says: "The live line compares the new copy with the last one, and takes what changed." }, { from: "live", to: "buyer", says: "Ana sees seat 5 turn grey." }],
    meets: ["map"], cards: ["strict", "same-read", "page-hears", "cache-hears"] },
};

// --- Cards -----------------------------------------------------------------------------------------------------------------
/** Up to three pieces side by side, with the words on the arrows between them. */
const line = (...parts) => (joins, breaks) => draw(parts.map(([key, entry, name], n) => piece(key, entry, name, n * 270, 0)), joins, breaks);
const three = (a, b, c, ab, bc, breaks) => line(["a", ...a], ["b", ...b], ["c", ...c])([joint("a", "b", ab), joint("b", "c", bc)], breaks);
const two = (a, b, says, breaks) => line(["a", ...a], ["b", ...b])([joint("a", "b", says)], breaks);
const ANA = ["user", "Ana"], SVC = ["service", "Service"], DB = ["postgresql", "Seats"], PAGE = ["browser", "Page"];
const cards = [
  { id: "store", choice: 1, job: "Where do the sold seats live?", decides: ["One seat, one owner: never sold twice", "A sale changes the seat and the booking together", "500 buyers a second, with an assumed 5 writes for each: 2,500 writes a second", "50 GB"],
    options: [
      { type: "sql", fit: "fits", why: "One transaction changes the seat, the booking and the news together. One write can hold a condition. And 50 GB fit on one machine. We assume that it can take 2,500 writes a second, and measure it.", take: ["postgresql", "mysql"], leave: { product: "A read copy of it", why: "By default PostgreSQL's copy runs a little behind. It is good for looking, but not for deciding who gets a seat." } },
      { type: "document-db", fit: "price", why: "A write to one document is all or nothing, and can hold a condition. The price: seat and booking are two documents, so you need a transaction over both, or one large document for each event.", take: ["mongodb"] },
      { type: "key-value", fit: "price", why: "DynamoDB takes a write with a condition. It has transactions too, for up to 100 items. The price: each question needs its own key, and \"all free seats in row 3\" has to be planned ahead.", take: ["aws-dynamodb"] },
      { type: "wide-column", fit: "no", why: "It is made for very many writes that do not ask first. Here every write asks first.", take: [], leave: { product: "Cassandra", why: "It can write with a condition. But its own guide says that this has a cost that counts, and should be used rarely." } },
    ],
    switchWhen: "One machine can't take the writes. Are there many sales at once? Divide the seats by event. Is one sale too large? Divide its seats by block of the hall. The price: seats in two blocks no longer fit in one simple transaction.",
    interview: "I chose a SQL database over DynamoDB because a new question, such as all free seats in row 3, needs no planning ahead. Both have transactions. I'd switch if one machine could not take the writes.",
    sources: [source("An UPDATE says how many rows it changed, and 0 when none fitted.", PG + "sql-update.html"), source("Streaming to a copy does not wait for it, unless you set it so.", PG + "warm-standby.html"), source("A write to one MongoDB document is atomic, and the filter can hold a condition.", "https://www.mongodb.com/docs/manual/core/write-operations-atomicity/"), source("DynamoDB refuses a write when its condition is not true.", "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/WorkingWithItems.html"), source("DynamoDB writes up to 100 items in one or more tables, all or none.", "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html"), source("Cassandra's conditional writes have a cost that counts, and are to be used sparingly.", "https://cassandra.apache.org/doc/latest/cassandra/developing/cql/dml.html")] },
  { id: "search", choice: 7, job: "How is an event found by words?", decides: ["An answer in half a second", "100,000 events, and few of them change"],
    options: [
      { type: "sql", fit: "fits", why: "A text index in the database we already have. It is new at once when an event changes, and there is nothing more to run.", take: ["postgresql"] },
      { type: "search", fit: "price", why: "It is better with typing mistakes, many languages and the best hit first. The price: a second store that has to be fed, and is a little late.", take: ["elasticsearch", "opensearch"] },
      { type: "vector-db", fit: "no", why: "It finds what means nearly the same. But Ana knows the name of the band.", take: [] },
      { type: "Look through every row", fit: "no", why: "It works for a hundred events. With 100,000, each search reads all of them.", take: [], sketch: two(SVC, ["postgresql", "Events"], "each row", ["b"]) },
    ],
    switchWhen: "There are millions of events, or people often type names wrong and find nothing.",
    interview: "I chose a text index over a search engine because 100,000 events are few, and there is no second store to feed. I'd switch if typing mistakes had to be forgiven.",
    sources: [source("GIN is the preferred kind of index for text search in PostgreSQL.", PG + "textsearch-indexes.html"), source("In Elasticsearch a change can be found within about a second, and not at once.", "https://www.elastic.co/docs/manage-data/data-store/near-real-time-search")] },
  { id: "strict", choice: 14, job: "How new must the answer be when a seat is taken?", decides: ["One seat, one owner: never sold twice", "A true seat map: at most 2 seconds behind"],
    options: [
      { type: "Always the newest", fit: "fits", why: "For taking a seat. The write goes to the one main database, and that decides. In PostgreSQL a second write to the same row waits, and then checks its condition again.", take: [], sketch: three(ANA, SVC, DB, "take seat 4", "if free") },
      { type: "A little late", fit: "price", why: "For looking at the map. It takes the load off the database. The price: now and then Ana presses a seat that has just gone. The write still says no.", take: [], sketch: three(ANA, SVC, ["redis", "Copy"], "show map", "1 s old") },
      { type: "My own changes at once, others later", fit: "no", why: "Ana would see Ana's own hold, but not that Ben was first. For a seat, it is Ben's change that matters.", take: [], sketch: three(ANA, SVC, ["postgresql", "Copy"], "take seat 4", "Ben? no", ["c"]) },
    ],
    switchWhen: "Being wrong now and then costs less than waiting: for the number of likes, for example.",
    interview: "I am strict where a seat is sold, and loose where it is shown, because only the sale can't be taken back easily. I'd be loose in both if two people could share the thing.",
    sources: [source("By default a second UPDATE of a row waits for the first, and then tests its condition on the new row.", PG + "transaction-iso.html"), source("A row that is locked for a change can still be read.", PG + "explicit-locking.html")] },
  { id: "hold-place", choice: 5, job: "Where does the hold live?", decides: ["Time to pay: 8 minutes, also when a server restarts", "Never sold twice", "500 new holds a second"],
    options: [
      { type: "In the database, beside the seat", fit: "fits", why: "Hold and sale are the same row, so one condition judges both. It outlives a restart. 500 more small writes a second are assumed to be fine for one database: measure it.", take: [], sketch: two(SVC, DB, "Ana, 10:08") },
      { type: "In a memory store, with an end time", fit: "price", why: "Redis sets a key only if it is not there, and lets it end by itself. The price: a write reaches the copies a moment later. If the server fails in between, a confirmed hold is lost. So the sale still has to check in the database.", take: [], sketch: line(["a", "redis", "Holds"], ["b", ...SVC], ["c", ...DB])([joint("b", "a", "8 min"), joint("b", "c", "sold")]) },
      { type: "In the memory of the server", fit: "no", why: "With two servers, each knows only its own holds. And a restart forgets them all.", take: [], sketch: two(ANA, SVC, "seat 4", ["b"]) },
    ],
    switchWhen: "The database can't take the writes for the holds beside the sales. Then the holds go to a memory store.",
    interview: "I keep the hold in the seat's own row and not in Redis because one write then judges both. I'd move the holds out if they were too many for the database.",
    sources: [source("SET with NX and EX writes a key only if it is not there, and gives it an end.", "https://redis.io/docs/latest/commands/set/"), source("Redis copies to its replicas without waiting, so a confirmed write can be lost.", "https://redis.io/docs/latest/operate/oss_and_stack/management/replication/")] },
  { id: "hold-end", choice: 20, job: "How does a hold end on time?", decides: ["Time to pay: 8 minutes", "Up to 50,000 holds at once", "A seat must come back even when a server stops"],
    options: [
      { type: "Judge it when somebody writes", fit: "fits", why: "The end time stands beside the seat, and the next buyer's write looks at it. Nothing has to run for the seat to come back.", take: [], sketch: two(SVC, DB, "free?") },
      { type: "A job that looks now and then", fit: "price", why: "It is simple, and can send a mail as well. The price: seats come back late, and not at all while the job stands still.", take: [], sketch: two(["scheduled-job", "Each minute"], DB, "over?") },
      { type: "A message that comes later", fit: "price", why: "SQS can hold a message back for up to 15 minutes, so 8 would do. The price: it can come twice, and it comes for paid seats too. So it has to look first.", take: [], sketch: three(SVC, ["queue", "In 8 min"], ["worker", "Worker"], "seat 4", "look") },
      { type: "A workflow engine with its own clock", fit: "no", why: "Temporal's timers live on when programs stop. But here a whole system would do the work of one comparison.", take: [], sketch: two(["workflow", "Workflow"], DB, "free 4") },
    ],
    switchWhen: "Several things have to happen at the end, in order: free the seat, tell the next one, write a mail.",
    interview: "I let the next write judge the end time and not a job, because then the seat comes back without any job. I'd use a workflow engine if many steps followed.",
    sources: [source("SQS holds a message back for at most 15 minutes.", "https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html"), source("A usual SQS queue can bring a message more than once.", "https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html"), source("Temporal keeps its timers. After a stop, a timer that was due goes on once all is running again.", "https://docs.temporal.io/workflow-execution/timers-delays")] },
  { id: "crowd", choice: 21, job: "What happens to the many at the opening?", decides: ["A fair opening: a million come at once, and 500 can be served each second"],
    options: [
      { type: "A waiting room", fit: "fits", why: "People get a place and see it. It can be bought: Cloudflare's shows about how long it will take, and lets people in by order or at random.", take: [], sketch: three(["user", "Crowd"], ["service", "Room"], SVC, "let me in", "500 / s") },
      { type: "A refusal with a time to come back", fit: "price", why: "It is quickly built, and it protects the rest. The price: luck and fast programs win, and that feels unfair.", take: [], sketch: three(["user", "Crowd"], ["rate-limiter", "Limit"], SVC, "let me in", "500 / s") },
      { type: "A queue for the orders", fit: "no", why: "It is good for work that nobody watches. But Ana wants to choose a seat now, and an order that waits for minutes asks for a seat that is long gone.", take: [], sketch: three(SVC, ["queue", "Orders"], ["worker", "Worker"], "seat 4?", "too late", ["b"]) },
      { type: "More machines", fit: "no", why: "All of them would write to the same database, and that is what cannot keep up.", take: [], sketch: two(["service", "200 servers"], DB, "too many", ["b"]) },
    ],
    switchWhen: "Programs call, and not people. Or never more come than you can serve: then you need none of it.",
    interview: "I chose a waiting room over a refusal because people see their place, and pressing faster does not help. I'd switch to a refusal for programs.",
    sources: [source("Cloudflare's waiting room shows an estimated time. The limits are active users and new users a minute.", "https://developers.cloudflare.com/waiting-room/reference/configuration-settings/"), source("It can go by who came first, or pick at random. Not every plan has all of these ways.", "https://developers.cloudflare.com/waiting-room/reference/queueing-methods/")] },
  { id: "same-read", choice: 2, job: "What answers the same map again and again?", decides: ["50,000 people look at one map", "A true seat map: at most 2 seconds behind"],
    options: [
      { type: "cache", fit: "fits", why: "One copy in memory that all servers share. It is made anew each second. When it is lost, the next second brings it back.", take: ["redis", "valkey", "memcached"] },
      { type: "cdn", fit: "price", why: "It stands close to the people and takes the crowd away from us. CloudFront can keep a file for as short as you like. The price: pages still ask again and again, and load the whole map.", take: ["aws-cloudfront"] },
      { type: "A read copy of the database", fit: "price", why: "It takes reads away from the main database. The price: it still puts the same 50,000 rows together for everybody who asks, so you would need very many.", take: [], sketch: line(["a", ...SVC], ["b", "postgresql", "Copy"], ["c", ...DB])([joint("a", "b", "all seats"), joint("c", "b", "changes", true)]) },
      { type: "An index and a larger machine", fit: "no", why: "An index helps to find a few rows among many. The map needs all of them, each time.", take: [], sketch: two(SVC, ["postgresql", "Large one"], "all seats", ["b"]) },
    ],
    switchWhen: "Only a few hundred people look. Then the database can answer them itself.",
    interview: "I chose a cache over read copies because the finished map is made once and read by all. I'd leave it out for a small sale.",
    sources: [source("Memcached keeps keys and values in memory.", "https://docs.memcached.org/"), source("CloudFront goes by the times you set, down to 0 seconds.", "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html")] },
  { id: "page-hears", choice: 3, job: "How does the page hear that a seat is gone?", decides: ["A true seat map: at most 2 seconds behind", "500 changes a second for 50,000 pages", "The page only listens"],
    options: [
      { type: "One open line from the server (SSE)", fit: "fits", why: "News only goes from the server to the page. The browser connects again by itself after a break. With HTTP/1.1 a browser opens only 6 for each site, so use HTTP/2.", take: [], sketch: two(["realtime-gateway", "Live line"], PAGE, "5 gone") },
      { type: "Ask again each second", fit: "price", why: "It is the simplest, and any server can answer. The price: the whole map each time, ten times as much data as the changes.", take: [], sketch: two(PAGE, SVC, "map?") },
      { type: "A line both ways (WebSocket)", fit: "price", why: "It works as well. The price: a line both ways is more to build and to run, and the page has nothing to say on it.", take: [], sketch: line(["a", ...PAGE], ["b", "realtime-gateway", "Live line"])([joint("a", "b", "nothing"), joint("b", "a", "gone")]) },
      { type: "A push message to the phone", fit: "no", why: "It is for people who are not looking. These are looking.", take: [], sketch: two(["external-service", "Push service"], ["mobile", "Phone"], "seat 5", ["b"]) },
    ],
    switchWhen: "The page has much to say too, such as in a chat or a game.",
    interview: "I chose one open line from the server over WebSocket because the page only listens, and the browser connects again by itself. I'd switch if both sides had to talk.",
    sources: [source("The line goes one way, and opens again by itself. Without HTTP/2 there are at most 6 for a browser and site.", "https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events"), source("WebSocket is a line both ways.", "https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API")] },
  { id: "cache-hears", choice: 24, job: "How does the copy hear of a sold seat?", decides: ["A true seat map: at most 2 seconds behind", "500 changes a second"],
    options: [
      { type: "Make it anew each second", fit: "fits", why: "One server reads the seats and replaces the whole copy. A mistake lives for one second only, because the next copy is read from the seats again.", take: [], sketch: three(DB, SVC, ["redis", "Copy"], "all seats", "each 1 s") },
      { type: "The program writes both", fit: "price", why: "The copy is new at once. The price: if the program stops between the two writes, the copy stays wrong until somebody makes it anew.", take: [], sketch: line(["a", ...DB], ["b", ...SVC], ["c", "redis", "Copy"])([joint("b", "a", "1 sold"), joint("b", "c", "2 sold")]) },
      { type: "The database's own log feeds it", fit: "price", why: "No change is forgotten, whoever made it. PostgreSQL can hand out its log like this. The price: one more program to run and to watch.", take: [], sketch: three(DB, ["worker", "Log reader"], ["redis", "Copy"], "log", "change") },
      { type: "Delete it with each change", fit: "no", why: "With 500 changes a second it would be deleted every 2 thousandths of a second. So it would be empty nearly all the time.", take: [], sketch: two(SVC, ["redis", "Copy"], "delete", ["b"]) },
    ],
    switchWhen: "Changes are rare, such as the text of an event. Then delete the copy when the text changes.",
    interview: "I make the copy anew each second and do not delete it with each change, because there are 500 changes a second. I'd delete it if changes were rare.",
    sources: [source("PostgreSQL can turn its log into a stream of changes. After a crash a change can come again.", PG + "logicaldecoding-explanation.html")] },
  { id: "news", choice: 19, job: "How do a sale and its news stay together?", decides: ["Paid means ticket", "The mail service may be down for an hour"],
    options: [
      { type: "Save the news with the sale (outbox)", fit: "fits", why: "One transaction writes the sale and a line \"tell about it\". Either both are there or none. A small program carries the lines to the queue. A line can go out twice, so the worker looks at its notes first.", take: [], sketch: three(SVC, ["postgresql", "Sale + news"], ["queue", "Queue"], "both", "later") },
      { type: "Read the database's own log", fit: "price", why: "Debezium reads the log of the database and sends such lines on, for example to Kafka, a system that keeps streams of news for many readers. The price: one or two more systems to run. For one mail for each sale that is much.", take: [], sketch: three(["postgresql", "Sales"], ["worker", "Debezium"], ["kafka", "Kafka"], "log", "news") },
      { type: "Two steps, one after the other", fit: "no", why: "The program can stop after the sale and before the news. Then Ana has paid, and no ticket ever comes.", take: [], sketch: line(["a", "postgresql", "Sales"], ["b", ...SVC], ["c", "queue", "Queue"])([joint("b", "a", "1 sold"), joint("b", "c", "2 lost")], ["b"]) },
    ],
    switchWhen: "Many other systems want to hear of many kinds of changes. Then reading the log pays off.",
    interview: "I save the news in the same transaction as the sale because then neither can be missing. I'd read the database's log if many systems had to listen.",
    sources: [source("The outbox keeps a service's own data and its news from going apart. Debezium sends the lines to Kafka.", "https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html"), source("For PostgreSQL, Debezium reads the write-ahead log.", "https://debezium.io/documentation/reference/stable/connectors/postgresql.html"), source("A usual SQS queue can bring a message more than once.", "https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html")] },
  { id: "services", choice: 18, job: "One service or several?", decides: ["A sale changes the seat, the booking and the news together", "A sale has to be done at once, and its ticket can wait"],
    options: [
      { type: "One, with clearly separate parts", fit: "fits", why: "Events, seats and bookings are parts of one program, each with its own tables. A sale stays one transaction. The ticket worker stands alone, because its work can wait.", take: [], sketch: two(["service", "Booking service"], ["postgresql", "Tickets"], "one sale") },
      { type: "One, all mixed", fit: "price", why: "It is the quickest to begin with. The price: after a year nobody can change the search without breaking the sale.", take: [], sketch: two(["service", "Everything"], ["postgresql", "Tickets"], "all") },
      { type: "One for each thing", fit: "no", why: "Seat and booking would live in two databases. When the second write fails, somebody has to take back the first.", take: [], sketch: draw([piece("a", "service", "Seats", 0, 0), piece("b", "postgresql", "Seats data", 300, 0), piece("c", "service", "Bookings", 0, 170), piece("d", "postgresql", "Bookings data", 300, 170)], [joint("a", "b", "1 sold"), joint("a", "c", "2 book"), joint("c", "d", "3 fails")], ["d"]) },
    ],
    switchWhen: "Several teams get in each other's way, or one part needs quite another number of machines.",
    interview: "I keep seats and bookings in one service because a sale is one transaction. I'd split off a part when a team of its own works on it.",
    sources: [source("A transaction makes several steps one: all of them count, or none.", PG + "tutorial-transactions.html")] },
];

// --- The whole -------------------------------------------------------------------------------------------------------------
const lesson = {
  v: 2, id: "ticket-sales", title: "Ticket sales",
  needs: [
    { id: "find", says: "See an event and find one: in half a second, among 100,000" },
    { id: "one-owner", says: "One seat, one owner: never sold twice" },
    { id: "time-to-pay", says: "Time to pay: a chosen seat is kept for 8 minutes" },
    { id: "paid", says: "Paid means ticket: one booking for each payment, or the money back" },
    { id: "opening", says: "A fair opening: a million people come at once, and none gets an error" },
    { id: "map", says: "A true seat map: at most 2 seconds behind" },
  ],
  chapters: [
    // 1. Requirements
    [
      { is: "words", title: "What we build", lines: ["People look for a concert, choose a seat on a map, pay, and get a ticket.", "It sounds like a small shop. But a shop has many of the same thing. Here each seat is there only once, and a million people may want it in the same minute.", "We begin with the simplest drawing that could work. Then we let it break, again and again, and repair one thing each time."] },
      { is: "words", title: "What to ask first", answers: [1, 2, 3], lines: ["Does each seat have a number, or do people stand? Here each seat has one.", "How long may somebody take to pay? Here it is 8 minutes.", "How many people come to the largest sale? Here it is a million, and nearly all at once.", "In an interview, ask such questions before you draw anything. Each answer changes the design."] },
      { is: "needs" },
      { is: "words", title: "What we leave out, for now", answers: [1, 2], lines: ["Signing in: we assume that Ana is signed in, and that the service knows who asks.", "Selling a ticket on to somebody else, prices that change with the demand, and showing the ticket at the door.", "Say this aloud in an interview. It shows that you saw it, and it keeps the time for what is hard."] },
    ],
    // 2. Back of the envelope
    [
      { is: "words", title: "The numbers we assume", answers: [2, 3, 4], lines: ["Nobody gives you all the numbers. Assume round ones, and say that you do.", "100,000 events are on sale. An event has 5,000 seats on average, and the largest has 50,000.", "10 million times a day, somebody searches or opens an event.", "At the largest sale a million people come. We assume that we can serve 500 of them each second."] },
      { is: "sum", sum: { title: "An ordinary day", lines: [
        { says: "Searches and views each second", work: "10000000 / 86400", is: 116, unit: "a second" },
        { says: "In a busy hour, assume five times as many", work: "116 * 5", is: 580, unit: "a second" },
      ], settles: "One database can be enough for that, with an index: a sorted list that says where to look. The ordinary day is not the hard part." } },
      { is: "sum", sum: { title: "How much is there to keep?", lines: [
        { says: "Seats of all events", work: "100000 * 5000 / 10^6", is: 500, unit: "million seats" },
        { says: "With 100 bytes for each", work: "500 * 10^6 * 100 / 10^9", is: 50, unit: "GB" },
      ], settles: "50 GB fit on one machine. So size is no reason to divide the data. Speed is another question." } },
      { is: "sum", sum: { title: "What must the database bear?", lines: [
        { says: "500 buyers each second, with an assumed 5 writes for each", work: "500 * 5", is: 2500, unit: "writes a second" },
        { says: "If a test shows that it can only do half of that, 1,250 writes, so many buyers each second", work: "1250 / 5", is: 250, unit: "buyers" },
      ], settles: "We assume that one database can do 2,500 writes a second, and test it before the sale. All the waiting hangs on this number: with 250 buyers a second, everybody waits twice as long." } },
      { is: "sum", sum: { title: "The largest sale", lines: [
        { says: "Serving a million people, 500 each second", work: "1000000 / 500", is: 2000, unit: "seconds" },
        { says: "In minutes", work: "2000 / 60", is: 33.3, unit: "minutes" },
        { says: "Until all 50,000 seats are on hold, if each person takes one", work: "50000 / 500", is: 100, unit: "seconds" },
      ], settles: "This minute is the hard part. After 100 seconds all seats are on hold, and most people still wait. So the page has to tell them early." } },
    ],
    // 3. Core entities
    [
      { is: "words", title: "One evening, five things", lines: [
        "Ana finds event 12, a jazz evening in Lisbon. Ana chooses seat 4, and it is kept for a while: that is a hold.",
        "Ana goes on to pay, so there is order 7. The money arrives, and Ana gets a ticket.",
        "Event, seat, hold, order, ticket: such things are called entities. The system has to remember each of them, and to tell it from all others of its kind.",
      ] },
      { is: "words", title: "What we remember of each", answers: [1, 2, 3, 4, 5], lines: [
        "Event: number, name, place, day.",
        "Seat: its event, row, number and price.",
        "Hold: number, seat, and for whom. How it ends is a question of its own, in chapter 8.",
        "Order: number, hold, seat, buyer, price, and how it stands: waiting, paid, money back, or closed. The number of a payment stands beside it. Once its seat is sold, we call it a booking.",
        "Ticket: its booking, and a code that nobody can guess.",
      ] },
      { is: "words", title: "How they belong together", answers: [1, 2, 3, 4], lines: [
        "An event has many seats, and each seat belongs to one event.",
        "A seat has one hold at a time, and in the end one booking at most. This is the rule that nothing may break.",
        "A hold leads to one order: its number may stand in one order only. A paid order leads to one ticket. To keep it simple, an order has one seat here.",
        "The number of a payment may stand beside one order only. So one payment never makes two bookings.",
        "Which kind of database keeps all this? Decide that after the first hard part, in chapter 8. Then you know what it has to be able to do. Until then our drawings simply take PostgreSQL.",
      ] },
    ],
    // 4. API and interfaces
    [
      { is: "calls", lines: [
        { call: "GET /events?words=jazz+lisbon", says: "finds events" },
        { call: "GET /events/12", says: "shows one event" },
        { call: "GET /events/12/seats", says: "gives the map: which seats are free" },
        { call: "POST /events/12/holds", says: "asks for seat 4. The answer is \"yours until 10:08\", or \"taken\"" },
        { call: "POST /orders", says: "makes an order from a hold, and gives the address of the page to pay on" },
        { call: "GET /orders/7", says: "says how order 7 stands: waiting for the money, paid, money back, or closed" },
        { call: "POST /payment-news", says: "is called by the payment company, and not by the buyer. It is signed" },
      ] },
      { is: "words", title: "Why they look like this", lines: [
        "These calls are our API: all that others can ask of us. GET only reads, so it does no harm to ask again. POST changes something.",
        "Taking a seat and paying are two calls. Between them a person looks for a bank card, and that can take minutes.",
        "A hold leads to one order: its number may stand in the orders only once. So when Ana presses \"Pay\" twice, even at the same moment, both calls end at order 7.",
      ] },
      { is: "words", title: "How an answer says how it went", answers: [2, 3], lines: [
        "Each answer begins with a number, its status. 200 means that all went well.",
        "409 means that the wish clashes with how things stand now: seat 4 is taken. That is no fault of the system. The page then shows Ana the seats that are left.",
        "429 means that you ask too often, and 503 that we can't serve anybody now. Both can say when to try again, in a line called Retry-After.",
      ] },
      { is: "words", title: "The payment company", lines: [
        "It has an interface too, and there we are the ones who call: \"Order 7 costs 80 euros.\" The answer is the address of a page, where Ana types the card number.",
        "Later the company calls us: \"Order 7 is paid.\" We don't take this from Ana's page, because anybody can make a page say so.",
        "That is why the news is signed. A signature is a mark that a stranger can't make, and that we can check. It covers the time as well, so a stranger can't send us old news again.",
      ] },
    ],
    // 5. Data flow
    [
      { is: "words", title: "One box, for now", lines: [
        "Before we draw what is inside, we follow Ana through one purchase. All that we build is still a single box.",
        "Ask three things at each step: What is read? What is written? Who waits?",
        "One story goes one way, without \"if\". What can go wrong comes in chapters 7 and 8.",
      ] },
      flow,
      { is: "words", title: "What the way tells us", answers: [1, 2], lines: [
        "Ana waits in steps 1 to 4, so they have to be quick. Step 5 is Ana's own time, and can take minutes.",
        "Step 6 comes from outside, at a moment that we don't choose. It has to work even when Ana has closed the page.",
        "Ana does not have to wait for step 7. Keep that in mind for chapter 7.",
      ] },
    ],
    // 6. System design
    [see, find, take, pay].map((step) => ({ is: "step", step })),
    // 7. Failures, security, growth and resilience
    [
      { is: "words", title: "Now something stops", lines: [
        "The drawing is complete: Ana can find, take and pay, and gets a ticket. It works as long as every part works.",
        "Now we stop one part after the other. Each time we ask: who still gets a ticket?",
        "The two marks \"later\" stay until chapter 8. Those faults happen even when nothing stops.",
      ] },
      { is: "step", step: news },
      { is: "step", step: goes },
      { is: "words", title: "Who still gets a ticket?", answers: [2, 3, 4], lines: [
        "First we stop what comes after the sale. All sales go on, and each ticket comes later.",
        "The mail service stops. The lines wait in the queue, and the worker tries again.",
        "The worker stops. The lines wait in the queue, until another worker takes them.",
        "The queue stops. The lines wait in the database, where they were saved with the sale.",
      ] },
      { is: "words", title: "What if the sale itself is hit?", answers: [1, 2, 4], lines: [
        "The payment company stops. Nobody can pay, so nothing is sold. But people can still find events, and the page tells them to try again later.",
        "One server stops. The others get its requests. Whoever was just being served presses again.",
        "The payment company was being served too, and it does not press. So we answer \"got it\" only once the payment is written. Without that answer, the company sends its news again.",
        "And if the news never comes? Then we ask. A small job asks the company about each order that still waits. Chapter 8 draws it.",
        "The load balancer stops. Then nobody gets in. So there are two of it, and the second takes over.",
      ] },
      { is: "words", title: "And when a database stops?", answers: [1, 2], lines: [
        "The first one stops. The second takes over. Until then nothing is sold, but no sale is lost.",
        "The second one stops. Sales wait, because both have to write. So large shops keep two copies, and wait for one of them.",
        "The old first one comes back. It must not go on writing. Otherwise both sell seat 4.",
        "A second database is no backup. It copies a wrong delete as well. So keep backups too, and try now and then to bring one back.",
      ] },
      { is: "words", title: "Who may do what?", answers: [1, 2, 3, 4], lines: [
        "Card numbers never come to us. What we don't have, nobody can steal from us.",
        "Anybody who finds the address for \"order 7 is paid\" can call it. So we look at the signature first, and throw away what has no right one.",
        "Order 7 is Ana's. If somebody else asks for it, the answer is no. The service checks this at each call, because people can change what a page sends.",
        "Somebody could take the whole hall and never pay. Then nobody else gets a seat. So one person can hold at most six seats.",
      ] },
      { is: "words", title: "What breaks first when it grows?", answers: [1, 2], lines: [
        "The database, because every sale goes through it.",
        "Many sales at once? Divide the seats by event. No sale needs seats of two events, so each stays one transaction.",
        "One sale that is too large? Divide its seats by block of the hall. The price: seats in two blocks no longer fit in one simple transaction.",
        "A million people in one minute are another matter. That is a hard part of its own, in chapter 8.",
      ] },
    ],
    // 8. Deep dives
    [
      { is: "hard", hard: oneOwner },
      { is: "words", title: "Three seats together", answers: [2], lines: [
        "Many people don't go alone. They want all their seats, or none.",
        "One transaction then makes one write for all three: \"Ana's, if they are free.\" The database says how many rows it changed. Is it only two? Then it takes both back, and Ana chooses again.",
        "Two such writes can wait for each other, as with locks. Then the database stops one of them, and the service tries that one again.",
      ] },
      { is: "hard", hard: hold },
      { is: "words", title: "When the payment company is slow", answers: [1, 2, 3], lines: [
        "Our call gets a time limit, for example 5 seconds. Otherwise all our servers soon wait for the company, and nobody can even look at an event.",
        "After that, we don't know whether the call arrived. So it carries the number of the order. If we send it again, the company sees that it is the same order.",
        "The order stays \"waiting\", and the job asks later. If the company still doesn't know the order when the hold is over, we close it.",
        "If the company is slow for everybody, we can make the holds longer. But then a forgotten seat comes back later too.",
        "There is another way: only reserve the money, and take it once the seat is sold. Then a payment that is too late is never taken: we only let the reservation go.",
      ] },
      { is: "hard", hard: opening },
      { is: "hard", hard: map },
    ],
    // 9. Any questions?
    [
      { is: "words", title: "The whole in one minute", answers: [1, 2, 3, 4], lines: ["A waiting room lets in 500 people each second. A load balancer sends them to one of several equal servers.", "A seat is taken with one conditional write in one SQL database, and it carries an end time.", "The payment company tells us, signed, that an order is paid. The last write checks that the seat is not sold yet and still has the hold. A job asks about orders that still wait, and sends money back.", "The map comes from a copy that is at most a second old, and a line sends what changed. Tickets are made later, from news that was saved with the sale."] },
      { is: "needs" },
      { is: "words", title: "What I would defend, and what I would change", answers: [1, 2, 3], lines: [
        "Defend the one write with a condition. The map may be late and a hold may end late, but no seat is sold twice.",
        "For a small sale, the waiting room and the copy of the map can go. The database can answer a few hundred people itself.",
        "With ten times more sales, divide the seats by event. With one sale ten times as large, divide its seats by block of the hall.",
        "Where people stand, no place has a number. Then number the places yourself, and give out any free one.",
      ] },
      { is: "words", title: "What is still open", answers: [1, 2, 3], lines: [
        "Programs that buy up seats. A limit of six seats for each person is a beginning.",
        "Watching it all: how many wait, how many holds end unpaid, how long orders wait for an answer about the money, how old the map is. An alarm rings when the map is older than 2 seconds for a while.",
        "A whole region that fails, which means all our buildings in one part of the world. Then the sale stops, and goes on later. For a concert that is better than a seat with two owners.",
      ] },
      { is: "levels",
        middle: ["Draws a way for each need, and can say what each part is for.", "Closes the gap between looking and writing when asked about it.", "Lets a job clear up old holds. That is good enough here."],
        senior: ["Finds the gap without being asked, and compares two ways to close it.", "Lets the next write judge the end of a hold.", "Is strict for the sale and loose for the map, and says why."],
        leading: ["Asks who gets in at the opening, and whether that is fair.", "Asks what the sale does when the payment company is slow.", "Shows with a sum that no search engine and no divided database is needed."] },
      { is: "practice",
        sayings: ["Don't ask and then take. Take, and see if you got it.", "A lock waits for a goodbye. A lease ends without one.", "A crowd at the counter stops the counter. A crowd at the door only waits.", "The map may be late. The sale may not."],
        sums: [
          { asks: "Two million people come, and you let in 800 each second. How long does the last one wait?", sum: { title: "The last one in the line", lines: [{ says: "Seconds", work: "2000000 / 800", is: 2500, unit: "seconds" }, { says: "Minutes", work: "2500 / 60", is: 41.7, unit: "minutes" }], settles: "More than 40 minutes. So the page must show the place, and say when all seats are on hold." } },
          { asks: "20,000 people look at a map that changes 200 times a second, with 10 bytes for each change. How much do you send out each second?", sum: { title: "Changes for everybody", lines: [{ says: "In MB each second", work: "200 * 10 * 20000 / 10^6", is: 40, unit: "MB" }], settles: "40 MB a second is little enough for one server's network. The open lines may still need more than one." } },
        ] },
    ],
  ],
  cards,
};

/** The lesson as the text of its file. */
export const asFile = () => `${JSON.stringify(lesson, null, 2)}\n`;
const FILE = fileURLToPath(new URL("../ticket-sales.json", import.meta.url));
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(FILE, asFile());
