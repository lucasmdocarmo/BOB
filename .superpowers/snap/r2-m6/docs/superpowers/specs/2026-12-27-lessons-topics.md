# What BOB's lessons cover

Written 2026-12-27. It goes with [the design of the lessons](2026-12-27-lessons-design.md) and [the checks](2026-12-27-lessons-checks.md). Extended four times the same day, and once more on 28 December: first after reading the learner's course, books and own cases (choice 19, sections 4 to 6), then after the learner filled the folder with their saved [Hello Interview](https://www.hellointerview.com/learn/system-design/) lessons (choices 20 to 27, sections 7 and 8), after reading their AlgoMaster folder (choices 28 and 29, sections 9 and 10), after the pages and videos on their list of links (choices 30 and 31, section 11), and last after four more videos and 16 more books (choices 32 to 35, sections 10 to 12). All 32 designs in it were read, and 37 lessons on basics, tools and method.

This is a list of topics in BOB's own words, to see which ground the lessons have to cover. No text, drawing or number of these sites goes into BOB. Each lesson gets its own requirements, sums and drawings, and its facts are checked against the makers' pages.

## 1. The choices that come back

The same choices return in one design after another. So each gets **one general option card**, written once, and each lesson only adds its marks and reasons.

| # | The choice, as a question | Options | Where it comes up |
|---|---|---|---|
| 1 | Where does the main data live? | SQL, key-value, document, wide-column, for numbers over time a time-series store, and for who knows whom a graph store | In nearly every design |
| 2 | What answers the same read again and again? | An index and a larger machine first, an answer made ready ahead, memory in the server, a cache, read copies, a CDN | Short links, news feed, tickets, video, top lists, local delivery, post search |
| 3 | How does the page hear of news? | Asking again, a question that is held open until there is news, one open line from the server (SSE), a line both ways (WebSocket), a push message to the phone | Chat, live comments, file sync, tickets, dating, rides, coding contests |
| 4 | What carries work that can wait? | Nothing (do it at once), a queue, an event log, publish and subscribe | News feed, chat, live comments, crawler, rides, ad clicks, video, post search |
| 5 | Two people want the same thing. Who gets it? | Look then write; one write that only works while it is free; a number that must not have changed; a locked row; one worker for each thing; a hold with an end time, in the database or in memory | Tickets, local delivery, rides, dating |
| 6 | Where do large files go, and by which way? | Into the database, through the servers, straight to object storage, with a CDN in front | File sync, video, chat |
| 7 | How is something found by words? | Looking through every row, a text index in the database, a search engine, a search by meaning | Tickets, post search |
| 8 | How is something found by place? | Plain columns, a geographic index in the database, the cells of a grid kept in memory for what moves all the time, a search engine | Rides, dating, local delivery |
| 9 | When is a list put together? | When it is read, when something is written, both: the well-known at reading, all others at writing | News feed, dating, top lists |
| 10 | How are very many events counted? | A row for each, a job now and then, a stream, an estimate | Ad clicks, top lists, likes, contest results |
| 11 | How is the data divided, and what if one part is much busier? | By person, by thing, by place. Found by remainder, by a ring or fixed slots, by ranges, by a table. A busy part is copied when it is read much, and split when it is written much | Rides, ad clicks, news feed, chat, rate limiter, top lists |
| 12 | How does a thing get its name, and how is a double noticed? | A running number, a random name, a fingerprint of the content, a number that the sender gives. For "seen before?" a unique rule in the database, a list in memory, or, when memory is short, a small one that can be wrong when it says yes (Bloom filter) | Short links, file sync, crawler, ad clicks |
| 13 | What happens when a step fails? | Try again after pauses that grow and differ, a queue with waiting times, not asking for a while (circuit breaker), a place for what never works, steps that take back, one place that leads all steps (workflow engine) | Crawler, rides, ad clicks, video |
| 14 | How strict must it be? | Always the newest, one's own changes at once and those of others later, a little late | Strict: tickets, stock, rides. A little late: feeds, video, counts |
| 15 | Where does a limit stand, and how does it count? | In each server, in a service of its own, at the way in; by fixed time, by sliding time, by tokens, by a steady drain; for each request or for what it costs | Rate limiter, crawler |
| 16 | Where does code run that is long or not trusted? | In the service, a virtual machine, a container, a function | Coding contests, video, crawler |
| 17 | How does the server know who is still there? | It finds out when it sends, a regular sign of life, a number on each message | Chat, live comments, rides |
| 18 | One service or several? | One, one with firm inner walls, or split by what grows apart | Short links, dating, coding contests |
| 19 | Something changes, and others must hear of it. How do the two stay together? | Two steps one after the other, the news saved in the same transaction and sent later (outbox), reading the database's own log, the news first and the change from it | Post search, tickets, local delivery, ad clicks, payments |
| 20 | How does something happen at a set time? | Asking the database now and then for what is due, a message that comes later, judging it when somebody looks, a workflow engine with its own clock | Tickets, rides, crawler, contests |
| 21 | More come than can be served. What happens to the rest? | A queue, a waiting room, a refusal with a time to come back, leaving out what the next one replaces, senders that send less, more machines | Tickets, contests, live comments, ad clicks |
| 22 | Urgent and bulk work share something scarce. Who goes first? | One line, the urgent read first, a line with workers of its own, a reserved share | Notifications, chat assistant, rides, crawler |
| 23 | A message is for somebody whose line another server holds. How does it get there? | All servers ask the database, publish and subscribe, a fixed server for each person or room, a list of who is on which server | Chat, live comments, rides |
| 24 | Something changed. How does the cache hear of it? | It runs out after a time, it is deleted with the change, a new name for each version, the program writes both together, the cache first and the database a little later, the database's own log feeds it | Short links, tickets, local delivery, news feed |
| 25 | How is a long list handed out? | By page number, after the last one seen, from a view that stands still | News feed, chat, live comments, post search |
| 26 | How do programs talk to the system? | REST, GraphQL, calls between own services (RPC), and between companies a call back when something happens (webhook) | In every design |
| 27 | What stands at the way in? | Nothing, a load balancer by connection or by request, an API gateway | In every design |
| 28 | A machine or a whole place is lost. What takes over? | A backup that has to be put back, a spare that waits, all of them at work with room to spare. And how far apart: another machine, another building, another region | In every design, at the stage "failure and growth" |
| 29 | How does the balancer choose a server? | By turns, by strength, the fewest open lines, the better of two at random, by the sender, by a ring | Rate limiter, chat, live comments, and wherever several servers do the same |
| 30 | It is full. A bigger machine, or more of them? | One bigger machine, a machine of its own for the part that is full, several equal ones behind a balancer if they keep nothing themselves (for the database see 2 and 11) | In every design, at the stage "failure and growth" |
| 31 | Who is signed in, and where is that remembered? | In the server, and the balancer always sends the person there; in one store that all servers ask; in a signed pass that the person carries; in a short pass that is renewed at the store. The sign-in itself can be left to another company. A program shows a key of its own | In every design where people sign in |
| 32 | How does a new version reach the users? | All at once with a short stop; server by server, so that old and new run side by side; a second full set, and then the switch; a few users first; switched on inside the program for some; the new one runs along unseen, with copied requests. On phones, whenever people update | In every design, at the stage "failure and growth" |
| 33 | Who may do what, and where is that decided? | By role; by who owns it or belongs to it; by facts such as team, place or hour; by a list for each thing. In each service, in one place that all ask, written in the signed pass, or by the database itself, row by row | Files that sync, documents that many write, shops with owners and guests |
| 34 | What is saved: how it is now, or everything that happened? | The state now; the state now and a list of changes beside it; only the changes, and the state is worked out from them | Digital wallet, payments, stock exchange |
| 35 | What does a message carry? | Only "this has changed", and the reader asks back; what the reader needs; what changed, before and after; the whole thing as it is now | Search in posts, news feed, wherever services tell each other something |

The first 19 come from the course, the books and the 16 open designs. **(Call)** 20 to 27 were added because each came up in at least three of the saved lessons, 28 and 29 because the AlgoMaster lessons and newsletters come back to them again and again, and 30 and 31 because a beginner meets them first. Until then they were only taken for granted. 32 to 35 come from the 16 books and the four videos. Each of them stood behind several checks and had no card.

BOB's catalogue has types and products for 1 to 4, 6, 7, 10, 13, 16 and 27. For the others the options are ways and not products: their cards show a small drawing in place of a list of products, with the products that can do it named in the reason.

## 2. Which lesson teaches which choice

"Main" is where the choice is taught in full, "again" where it returns.

| Lesson | Main | Again |
|---|---|---|
| **One shop grows** (the basics, part 1) | 29, 30, 31 | 1, 2, 6, 11, 14, 24, 27 |
| **The shop stays open** (the basics, part 2) | 28, 32 | 4, 12, 13, 15, 21 |
| **The shop opens its door** (the basics, part 3) | 26 | 3, 12, 25, 31, 33, 35 |
| **Ticket sales** (first) | 1, 5, 7 | 2, 3, 14, 18, 19, 20, 21, 24 |
| **URL shortener** (question is in BOB) | 2, 12, 24 | 1, 4, 18 |
| **News feed** (question is in BOB) | 4, 9, 25 | 1, 2, 11, 14, 24 |
| **Chat system** (question is in BOB) | 3, 17, 23 | 1, 4, 6, 11, 25 |
| Files that sync | 6, 33 | 3, 12, 14 |
| Ride matching | 8, 11, 20 | 3, 5, 13, 22, 23 |
| Ad clicks | 10 | 4, 11, 12, 13, 19, 21 |
| Web crawler | 13 | 4, 12, 15, 20, 22 |
| Rate limiter | 15, 27 | 11, 14 |
| Coding contests | 16, 21 | 3, 9, 10, 20 |
| Video platform | | 2, 4, 6, 13, 16 |
| Top lists | | 2, 9, 10, 11 |
| Live comments | | 3, 4, 11, 17, 21, 23, 25 |
| Dating app | | 5, 8, 9, 14 |
| Local delivery | | 2, 5, 8, 14, 19, 24 |
| Search in posts | 19, 35 | 2, 4, 7, 10, 25 |

- **The basics (Call):** one small shop, told in three short lessons. A beginner meets the words here before the first question. They are written after the first four, and stand before them on Home. They are no interview questions, so they are not counted among the sixteen.
  - **Part 1, "One shop grows".** First Ada's one tap is followed from the phone to the database and back, with the two numbers that come back in every lesson: how long one request takes, for most people and for the slowest one in a hundred, and how many come in a second. Then more and more people come, and each repair shows the next thing that is full: a bigger machine, a machine of its own for the database, a second server with a balancer, where it is remembered that Ada is signed in, an index before any cache, a cache and what is old in it, pictures that lie outside the servers and near the people, and copies for reading that are a little late. Copies help only with reading: when there is too much writing, the data has to be divided.
  - **Part 2, "The shop stays open".** Now things go wrong: work that may wait goes into a queue, an answer gets lost and the order comes twice, a flood is held back, a helper becomes slow, somebody has to notice it, a table is deleted by mistake and only a backup helps, a machine or a whole building is lost, and a new version comes that has a fault: how many people meet it, and what is the way back?
  - **Part 3, "The shop opens its door".** Another company wants to order at Ada's shop by program, and there is an old app that nobody updates. The door gets its shape in eleven decisions (section 12): what can be asked for, what comes back, who may do what, and how it changes later without breaking anyone. Then a stranger's page tries to order in Ada's name.
  - At the end, one tap is followed through the whole drawing again.
- **The first four** teach 12 of the 35 choices in full and touch seven more, among them the most frequent ones.
- **The next six** add eleven that are still missing.
- **The last six** are for practice, and good questions to try without a lesson first. Only the last one adds main choices, 19 and 35.

14 and 18 have no main lesson. They are asked in every design, so each lesson has a line on them. 22 is taught in notifications and 34 in the digital wallet, two of the further questions.

## 3. What makes such a lesson good

Seen in how these designs are built up, and kept as rules for BOB's own:

1. Take the three needs that matter most and say aloud what is left out.
2. One drawing for each need. The simplest thing that works comes first, with its weakness named.
3. The weakness is what the deep dive repairs. So the theory answers a question that the learner already has.
4. The weak way is shown too, because it is what most people say first.
5. A sum is there only when it settles a choice.
6. The end says what is expected of a middle, a senior and a leading engineer.

The course and the books agree with this, and add four rules:

7. A short story with two named people breaks the simple drawing. The proper name of the fault comes after the story.
8. The learner guesses before any repair is shown.
9. Each repair is followed by what it still doesn't solve, or what it costs.
10. A part appears only when a need or a fault calls for it. Lists of parts teach little.

The saved lessons and videos add these:

11. A weak place in the simple drawing gets a small mark, "later". The deep dives take these marks one by one. A dangerous one, such as strangers' programs on the own server, is repaired at once.
12. The needs stay on the screen. Each is ticked when a part meets it, and all are gone through again at the end.
13. A quality has an object and a number: "search answers in half a second", not "fast".
14. "Not needed, because the sum says so" earns the same praise as a good part.
15. Sometimes a repair looks right and still has a hole. The learner looks for it.
16. The need itself may change. Must every comment arrive when nobody can read them all?
17. One drawing grows through the whole lesson, in about ten small steps.
18. **Weak**, **Good** and **Strong** show only after the learner's guess. Before that they would give the answer away.
19. What only shows in motion or over time gets a small model to try (section 9). The learner changes one thing at a time.

The videos add two:

20. A repair can break a need that was already met. Its tick goes away, and the next step has to bring it back. A second chat server is the best example.
21. What the user feels comes before the repair, in one sentence: "Ada waits six seconds". Only then comes a new part.

And two things BOB does differently: every choice shows its options by type with products, and the learner's own drawing is judged against the ways of the lesson.

## 4. What the learner already has for each lesson

Their own 25 worked cases, 103 drawings (all in Excalidraw's hand-drawn style, every arrow attached at both ends) and 70 exercises can be used as they are. They were compared with the course and the site: only code, table headings and names are the same. E is the number of an exercise.

| Lesson | Own cases | Exercises | Still to be written |
|---|---|---|---|
| Ticket sales | 19, and 23 for paying | E1, 14, 20, 48, 50 | Seat map, waiting room, search for events |
| URL shortener | 5, 4, 2 | E17, 36 | Little |
| News feed | 8 | E3, 21, 34, 39 | How posts are ranked |
| Chat system | 9, and 14, 7 | E24, 47 | Large groups, pictures |
| Files that sync | 12, 21 | E7, 18, 43, 54 | Two versions of one file |
| Ride matching | 14, 13, 15 | E29, 66 | One driver, one trip: offer and accept |
| Ad clicks | 18, 16 | E31, 53, 64 | The click's way to the page, fraud |
| Web crawler | 6 | E30, 38, 69 | Pages that fail again and again |
| Rate limiter | 1, 2 | E25, 60 | Little |
| Coding contests | 22 for the list of results | E23, 38, 55 | Most of it, above all how foreign code runs |
| Video platform | 11 | E26, 54 | Live video, protection |
| Top lists | 22, 10, 18 | E28 | The last hour, always moving |
| Live comments | 9 and 14 in part | E27, 49 | Most of it |
| Dating app | 13 and 8 in part | E22 | Most of it |
| Local delivery | 13, 15 and 19 in part | E19, 66 | Most of it, above all stock in many shops |
| Search in posts | 20 and 10 in part | E32, 57, 70 | Most of it, above all how the index is made |

So eight lessons start with a good part done, four with some of it, and four nearly from nothing.

## 5. Further questions

**With an own case ready.** Each could become a lesson with less work than the last six above. **(Call)** They come after the sixteen, in this order: notifications (7), payments (23), search suggestions (10), nearby places (13), metrics and alarms (17), mail service (20), digital wallet (24), maps (15), message queue (16), object storage (21), key-value store (3), stock exchange (25). Hotel booking (19) is told within ticket sales, unique numbers (4) within the URL shortener, and consistent hashing (2) within the rate limiter.

**Without an own case.** The saved lessons hold more that is asked in interviews: job scheduler, auction, flash sale, documents that many write at once, online chess, price watcher, news collector, run tracker, trading app. The AlgoMaster list adds sign-in for many apps, putting new versions of programs on machines, a load balancer itself, and video calls. Video calls would bring one more choice: may a late piece be dropped? **(Call)** Flash sale is told within ticket sales. The job scheduler comes first among the others, because choice 20 decides it. The rest waits until the learner asks for one.

**With a model in them.** The two courses on machine learning and generative AI hold twenty questions. They need new parts in the catalogue and new choices, so they are a group of their own **(Call)**:

- **Generative AI:** a chat assistant, answers from a company's documents, sentence completion while typing, pictures from text, portraits of a person, video from text. The other four in the course are mostly about building a model, not a system.
- **Machine learning:** blurring street pictures, similar homes, search by picture, video search, video suggestions, event suggestions, ad clicks, a ranked feed, people you may know, harmful posts.
- **New choices for them:** answers worked out ahead or live; one model or a cheap one before a careful one; exact or nearly exact search for what is alike; where the model gets its facts; how documents are cut into pieces; train one, adapt one, or use one as it is.

The course on generative AI says almost nothing about numbers, interfaces and failure. BOB would have to add these.

## 6. Numbers to correct before they are used

Found in the learner's own cases, and worked again. Their files were not changed.

| Where | It says | Right is |
|---|---|---|
| 13, lines 60, 126, 188 | Geohash cells of length 6 for 1 km around | Such a cell is 1.2 by 0.6 km, so nine of them reach only 0.6 km in one direction. Length 5, or more cells |
| 19, line 77 | A rule "rooms minus booked is never below 0" | It forbids the 10 percent of overbooking that line 55 allows |
| 22, line 79 | 500 million players at 26 bytes are 65 GB | 13 GB |
| 2, line 95 | A new machine takes over 143 GB at 1 GB/s in seconds | About 143 seconds, however many send to it |
| 23, lines 44 and 51 | Card details in the call and in the table | Against its own lines 12 and 64: only a token of the payment company |
| 22, line 71 | Points times 10^10 plus the time, as one number | A sorted set in Redis keeps it exact only up to about 900,000 points |
| Playbook, line 27 | 100,000 seconds for a day errs on the safe side | It makes a rate 14 percent too small. That is the unsafe side |
| 21, lines 130 and 132 | 100 PB is raw space in one line, and content in the next | One of the two. As content, there are about 1.7 billion objects |

Names of employers and customers in the file "System Design" stay out of BOB.

## 7. A sketch of each lesson

Where each lesson starts, what is hard in it, which sum settles something, and what can be pressed. The numbers are assumptions made for BOB, and the sums were worked out by a program. It is a sketch: the needs, the facts and the drawings are made when the lesson is written.

| Lesson | The first answer, and how it breaks | The hard parts | A sum that settles something | Failures to press |
|---|---|---|---|---|
| Ticket sales | Look whether the seat is free, then write. Two people own it | One seat, one owner. A hold that ends. The minute the sale opens. A seat map that is true | A million people, 500 let in each second: the last one waits 33 minutes. So there is a waiting room, and it says how long | Freeze the buyer's program. Send a false "paid". Stop the job that clears the holds |
| URL shortener | A counter in each server. Two links get the same name | Names without doubles. A fast answer. A link that is switched off | 30 million visitors with 5 clicks a day are 1,700 clicks a second, against a few new links. Reading decides | Switch a link off. Empty the cache. Start a second server |
| News feed | Collect and sort all posts when the page opens. Slow for those who follow many | Very well known authors. One post that everybody reads. A list that moves while one scrolls | 50 million followers at 100,000 writes a second: 500 seconds for one post. So the well-known are added at reading | Mira blocks Jonas. Stop the workers for an hour. The busiest entry runs out |
| Chat system | One server that knows all open lines. With two of them, half of the messages get lost | Finding the friend's server. Several devices, some of them off. Holes after a tunnel. Large groups | 60 million lines with a sign of life every 30 seconds are 2 million a second. So none of them is written to the database | Cut the phone's line. Open a second device. Restart a server with 300,000 lines |
| Files that sync | The whole file through the server, in one go | Going on after a break. How the other devices hear of it. Two versions of one file | 20 GB at 50 Mbit/s take 53 minutes. In pieces of 10 MB, a break costs less than two seconds | Stop at 90 percent. Lose the message "done". Change a file on two devices without a line |
| Ride matching | Places in two plain columns, and a timer in one server's memory | The flood of places. One offer for each driver, held as long as they may think. A driver who does not answer. All of them in one part of the town | 2 million drivers, a place every 4 seconds: 500,000 writes a second. So they do not go to the main database | The driver says yes one second too late. The spare memory store takes over |
| Ad clicks | A row for each click, added up when somebody looks | Counting while they come. Doubles and invented clicks. One ad that everybody clicks. Clicks that come late | 8,000 clicks a second of 100 bytes are less than 1 MB a second. One machine can take that in, so it is how fresh the count must be that decides | Restart the counter halfway. Deliver a click a day late. Give one ad half of all clicks |
| Web crawler | One program in a loop: fetch, read, save | Steps that can be repeated alone. Being polite to each site. Seen address, seen content. Sites without an end | 2 billion pages in 10 days are 2,300 a second. At 100 KB each, that is 1.9 Gbit/s. A few machines can do it, so waiting politely is the hard part | A page that stops each worker. A site that makes new pages for ever |
| Rate limiter | Each server counts for itself | One count for all. Where it stands. What happens without the counter. New rules without a new version | 10 servers with a limit of 100 each let 1,000 through. So they need one count | Take the counter away. Two requests at once. 300 pupils behind one address |
| Coding contests | Run the program inside the web server | Walls around strangers' programs. The last minute. News of the result. The list of the best | 5,000 programs with 40 tests of 0.2 seconds each are 40,000 seconds of work. 100 processors need 400 seconds for it. So they wait in a line, or more machines start before the end | A program that never ends. A program that calls out. All send in the last minute |
| Video platform | Keep the file as it came, and send it whole | Many formats as jobs. Weak lines. One video that all watch | 6 GB at 80 Mbit/s take 10 minutes before the first picture. A piece of 4 seconds at 5 Mbit/s takes a quarter of a second | One format fails. The upload stops halfway |
| Top lists | A row for each view, sorted for each visitor | The last hour, always moving. A list from many parts. Exact or nearly | 5 billion views a day are 58,000 a second. So views are put together before they are saved | The counter starts at zero. The hourly job does not run |
| Live comments | Each viewer asks every few seconds | A line in one direction. Which server needs which comment. One room with everybody in it | 700 comments a second for 500,000 viewers are 350 million sends a second, and nobody can read 700. So the need changes | Cut a line for 8 seconds. Make one room famous |
| Dating app | Look for the other's yes, then save one's own. Two at once miss each other | A match is never missed. Suggestions that fit, and never twice. Somebody moves to another city | 10 million people with 80 answers a day: 9,300 writes a second and 40 GB a day at 50 bytes each. So the answers need a store made for many writes | Both say yes in the same second. Move to another city. Block somebody |
| Local delivery | Stock and orders in two stores, changed one after the other | Shops that can be there in time. Stock from several shops. All of the order or nothing | 2 million orders a day with 20 looks for each: 460 reads and 23 orders a second. So the stock is shown from a copy, and asked again when somebody orders | Two take the last milk. The payment fails. A river lies between |
| Search in posts | Open every text and look for the word | Lists of words. How the index hears of news. Likes that change all the time. Very old posts | 20,000 likes a second, and 60 words in a post: 1.2 million changes to the index each second. So a like does not change it at once | Stop what feeds the index. Empty the index. Delete a post |

## 8. What is expected of whom

For the chapter of stage 7. The saved lessons describe three levels for nearly every design. These are the signs that come back, in a form that can be checked. **(Call)** BOB uses them to say what to practise next, and not as a mark.

| | Middle | Senior | Leading |
|---|---|---|---|
| The simple design | Complete: every need has a way through the drawing. Can say what each part is for | Quick, so that time is left | Quick, and says where it is enough and at which number it no longer is |
| The weak places | Sees them when asked | Names them unasked, and takes two of them apart | Three or more, also those that nobody asked about |
| A choice | One way that works, with a reason | Two ways compared, with the price of each | What would turn the choice around, and how to change later while people use it |
| Numbers | Works them out when asked | Uses one when it settles something | Shows with one that a part is not needed |
| When something stops | Can say what is lost | Has the answer ready for the parts that matter | Cost, watching, new versions and the limits of other companies as well |

For the first four lessons:

| Lesson | Middle | Senior | Leading |
|---|---|---|---|
| Ticket sales | A job that clears old holds is good enough | The end of a hold is judged when somebody writes. Strict for buying, loose for looking | Who gets in, and is that fair? What does the sale do when payment is slow? |
| URL shortener | One way to make names. A cache when asked | Compares the ways. Knows what happens to a link that is switched off | Several regions. Names that can be guessed |
| News feed | From collecting to writing ahead, with a hint | The mix for well-known people, and its price | The way from a million to hundreds of millions of people |
| Chat system | Sees that a second server breaks it | Counts lines and messages. Closes the holes after a break | New versions without cutting all lines at once |

## 9. Small models that move

For [section 4 of the design](2026-12-27-lessons-design.md). There are 24. Dots are requests, bars fill up, and the learner changes one thing at a time. The numbers are BOB's own, and a program worked them out. **(Call)** for all of them.

| Model | What moves | The learner changes | What they see | For |
|---|---|---|---|---|
| **Two at once** | Two buyers go for seat 4. Each looks, and writes 40 thousandths of a second later | How much later the second one starts, and then "look, then write" or "both in one step" | With two steps, both are told yes when the second one looks in that gap. In one step, never | 5, ticket sales |
| **The second "paid"** | The payment company calls "paid", and the shop sends the ticket | The shop's "OK" gets lost | The company calls again, and a second ticket goes out. When the shop keeps the number of the payment, and checks it in the same step as the ticket, there is one | 12, ticket sales |
| **One of three dies** | 900 requests a second go to three servers. Each can do 400 | How many servers there are, then one is crossed out | Three are 75 percent busy. The two that stay would need 113 percent, so both fall. With four, the three that stay are at 75 | 28, the basics |
| **Who gets the next one?** | Requests go to a strong server (400 a second) and a weak one (100) | The rule of the balancer | By turns, the weak one is full at 200 a second in all. By strength, only at 500 | 29, the basics |
| **Slow, not dead** | 300 requests a second, and 60 lines to the database | How long the database takes for one | At 0.1 seconds, 30 lines are in use. At 0.5 it would need 150: 120 a second get through, and 180 more wait after each second | 13, 21, the basics |
| **The chain and its twin** | A request through three parts, each up 99.5 percent of the time | Which part gets a twin | Down 131 hours a year. With a twin for the middle part still 88. With twins for all three, less than one hour, as long as twins don't fail together | 28, the basics |
| **One more cache** | 20,000 reads a second, 95 percent of them answered by four caches. The database can do 6,000 | A fifth cache, by remainder or by ring | By remainder, 80 percent of the entries move, and at first 16,200 reads a second hit the database. By ring it is about 20 percent and 4,800 | 11, rate limiter |
| **The turn of the minute** | 100 a minute are allowed. Dots run along a clock | When the burst comes, and how the limit counts | In fixed minutes, 200 get through within two seconds. With a bucket of 100 tokens that fills up again within a minute, 103 | 15, rate limiter |
| **Who speaks first?** | A phone and a server. News comes once a minute, later every second | Asking every 5 seconds, a held question, one open line, a line both ways. Then the line is cut for ten seconds | In the quiet time, asking takes 12 trips for one piece of news. After the cut, only who names the last thing they got, to a server that has kept the news, loses nothing | 3, chat system |
| **The cut line** | Two regions, one last seat, a buyer in each | For each button in the region that does not keep the seat: "decide alone" or "refuse" | Alone, the seat is sold twice. Refused, only the region that keeps it sells it, and looking works in both | 14, news feed or ticket sales |
| **Who remembers Ben?** | Ben clicks, and the balancer sends him to three servers by turns. A note says that he is signed in | Where the note lies: on one server, in one store for all, or on a pass that Ben carries. Then that server is crossed out, or Ben is blocked | On one server, two of his next three clicks ask for the password again. With the store or the pass, none do. But after the block, the pass still lets him in until it ends | 31, the basics |
| **All try again** | 600 calls fail at the same moment. The other side can do 200 a second, and falls when more than 300 come. No new calls come meanwhile | How long each one waits: all of them one second, or spread over three seconds | All together make it fall again, each time. Spread, about 200 come in each second, and after three seconds all are through | 13, the basics |
| **The thin line** | Pieces of two seconds fill the memory of a player | The speed of the line, and whether there is one quality or several | With one quality of 20 Mbit/s and a line of 2, each piece takes 20 seconds, and the picture stands still. With one of 1 Mbit/s as well, a piece takes one second, and the film goes on | 6, video platform |
| **Never catching up** | A stream of views, a counter, and a bar for what waits. The counter stops for 45 minutes | How much more than the stream the counter can do | Just as much: the bar never gets shorter. Half as much again: 90 minutes. Twice as much: 45 | 10, ad clicks and top lists |
| **The open offer** | Two riders, one driver, and a hold drawn as a ring that gets smaller. The driver may think for ten seconds | How long the hold lasts | With five seconds, a second offer comes while the first is still open. With twelve, there is one at a time | 5, 20, ride matching |
| **One polite line** | Addresses in colours, one colour for each site, ten workers, and a gate that lets one page a second through for each site | How many workers there are, and whether the colours come one after the other or mixed | With one colour, it is one page a second, for ten workers and for a hundred. With ten colours mixed, it is ten | 15, web crawler |
| **Old and new together** | Four servers, 100 orders a minute, one database. One server gets the new program after each minute | The column is renamed at once. Or a new one is added, and the new program fills both and reads the old one until no old program runs. Then "Go back" | Renamed at once, 250 orders fail until the last server is changed, and as many on the way back. In small steps, none, as long as the old column is there | 32, the basics |
| **The eggs come back** | Two phones and a server, each with a list. One phone has no signal and takes off the eggs. The other adds bread | How the two are joined: keep all, the last list wins, or note also what was deleted | The eggs come back, or the bread is gone, or both are right | 14, files that sync |
| **Half a wish** | A phone, a server and four seats | Four calls, or one for all four. Then the phone is switched off after the second call | With four calls, two seats stay blocked until the hold ends. With one call, saved in one step, it is four or none | 5, 26, the basics |
| **Who sent that?** | Lea's browser with a cookie that goes along to her bank from any page, the bank, and the page of a stranger. Some browsers hold such a cookie back unless the bank asks for the opposite* | A second secret in the form, on or off | Without it, the stranger's page sends the order, the cookie goes along by itself, and the money is gone. With it, the bank refuses | 31, the basics |
| **Where was I?** | A reader goes along 30 entries, adds one to a sum for each, and notes its place now and then. It is stopped after entry 27 | How often it notes the place, and whether place and sum are saved together | Noted after each ten, it goes back to 20 and the sum is 37. Noted after each one, at most one entry counts twice. Saved together, it is always 30 | 10, 13, ad clicks |
| **The knee** | One server that needs a tenth of a second for each request, on average. The requests come by chance, one is served at a time, and some take longer than others | How busy it is | Half busy, a request takes 0.2 seconds in all, on average. At 80 percent 0.5, and at 95 percent 2 | 30, the basics |
| **How many must answer?** | Five copies of one value | How many must confirm a write, how many are asked at reading, and which copies are crossed out | With three and three, a reader always meets a copy that has the newest, and two may be down. With one and one, it can be old. With five and one, a single dead copy stops all writing | 14, 28, key-value store |
| **One change, lit boxes** | The same program twice, cut by layers and cut by business | The change: a new field for the booking, or another database | The field opens three layers, but only one part of the business. The database opens one layer, but all four parts. Neither cut always wins | 18, section 10 |

## 10. A later group: the design inside one program

The learner asked for system design **and** software architecture from the start. The lessons above teach the first. Their AlgoMaster folder holds 33 small designs that run inside one program, such as a parking lot or a lift. They teach the step from one box of a large drawing to its code. **(Call)** They become a group of their own after the sixteen, because they need another kind of drawing.

**Ten of them, in this order:**

| | Small design | The one idea | The same problem, large |
|---|---|---|---|
| 1 | Tic-tac-toe | A rule lives where its data lives. No pattern yet | |
| 2 | Parking lot | A rule that changes is a part of its own | |
| 3 | Library | A title is not a copy of the book | |
| 4 | Shared expenses | One job, done in three ways | Digital wallet |
| 5 | Vending machine | What is allowed depends on what happened before | |
| 6 | Logging | A new destination, and the writer stays as it is | Metrics and alarms |
| 7 | A cache that throws out the oldest | One simple front, two structures behind it | URL shortener |
| 8 | Publish and subscribe | The sender does not know who listens | Live comments |
| 9 | Cinema tickets | Look and take are one step | **Ticket sales** |
| 10 | Lift | One decides, many work | Ride matching |

**The best pair is 9.** The learner opens the box "Booking" in the large drawing and sees what is inside: the same problem, the same button "Two at once".

**The drawing.** A box has a name, what it knows and what it does. There are four arrows: **is a kind of**, **owns**, **knows**, **makes**, each with "one" or "many" at its end. An arrow is not a request here. A call can be followed step by step, and a step that no box can do is a gap. Four to seven boxes are enough. BOB's canvas can't do any of this today.

**The way.** Three needs. A short story, in which a noun becomes a box only when it has data or a rule. Each verb goes to the box that has the data. Then one call is played. Then the need changes. A pattern comes only when the change would open boxes that work, or when a second way arrives. It is too much when nobody can name the second case.

**Eight choices come back:** one job in several ways; what is allowed depends on the past; who hears that something happened; who makes the objects; how to reach the one shared thing; kinds of a thing; two callers at once; a foreign company's form.

**Twelve checks to begin with.** They are not among those of [the checks](2026-12-27-lessons-checks.md), because those judge large drawings.

| When | Level | BOB asks |
|---|---|---|
| "Taken" is noted on a thing that is used again, such as the seat and not the seat of this showing | Critical | Sam has Friday. What does the buyer for Saturday see? |
| One box stands for the kind and for the piece | Mistake | Three copies are on the shelf. Which one did Ada take? |
| The same fact is kept in two boxes | Mistake | They differ. Which one is right? |
| Somebody outside looks at the data and then changes it | Mistake | Who else can change this without being asked? |
| No box can do what a need asks | Mistake | Which box takes the first step? |
| The sender calls all listeners in turn | Mistake, for money or stock Critical | The first one fails. Who still hears of it? |
| Several boxes ask "which kind is it?" | Warning | A scooter comes. How many boxes do you open? |
| One box does everything | Warning | Say what it does, without the word "and" |
| All reach for one shared thing by themselves | Warning | How does a test get a fresh one? |
| The rules name another company's box | Warning | You change the payment company. What changes with it? |
| A kind adds nothing, or refuses what its parent promises | Suggestion | What does it do differently? |
| A pattern without a need | Suggestion | Which second case is it for? |

### The step before: one program is cut

The small designs show the inside of one box. What was missing is how a whole program is cut into parts, and when a part becomes a program of its own. The learner's books on architecture have it. **(Call)** It becomes the first lesson of this group, before tic-tac-toe, because it follows from choice 18.

**One story, eight versions: a bicycle repair shop.** Each version is right until its need changes. Only the eighth goes too far.

| | What happens | What breaks | What is changed |
|---|---|---|---|
| 1 | One small program, with a piece of code for each button: book, make a price, pay, send a text message | Nothing | |
| 2 | Customers want to see the price at home | The discount was copied, and there are two prices | The rules move out of the screens, into one place |
| 3 | The company for text messages is changed | The rules have to be opened for it | The rules say what they need, and a small part translates |
| 4 | The accounts join in. For the mechanic, a "job" is a bicycle on the stand. For the accounts, it is a bill | Each change for one hurts the other | Two parts, each with its own "job" |
| 5 | The report at the end of the month | The counter stands still while it runs | A copy for reading |
| 6 | A second shop connects its own program to this one | Each new name inside breaks something there | A fixed form for the outside, and the inside stays free |
| 7 | In spring, everybody books online at once | Booking needs ten times as much, and copies of the whole program are too dear | Only booking becomes a program of its own, with its own data |
| 8 | Somebody makes a program out of every noun | One price needs five calls, and if one fails, there is no price | What belongs together is joined again. Booking stays alone |

**Six choices come back:**

| The choice | Options, and their price |
|---|---|
| What is cut first? | By layers: fine for a small program, but each new function crosses all of them. By business: functions stay in one part, and a few things exist twice. By what changes together: fits best, but one has to know it already |
| Where does a rule live? | In the code of the button: quick, until a second button needs it. With the data that it guards: for rules that depend on each other. In a history of all that happened: for money and evidence, but each screen needs a view made for it |
| Who may know whom? | Each layer knows the one below: simple, but the rules hang on the database. The rules know nobody, and all else is plugged in: easy to test and to swap, and more parts |
| Call it or announce it? | A call: easy to follow, and both have to be there. An announcement: listeners come and go, but nobody sees the whole way any more |
| How do two teams share something? | The same code: only for things that must agree. The form of the other one is taken over: quick, and their changes become yours. It is translated: work, but peace. Both have their own: cheap for small things |
| When does a part become a program of its own? | When it grows differently, fails differently, or a team wants to publish alone. "Tidier" is not a reason, because walls inside one program do that too |

**Ten checks for a drawing of modules,** beside the twelve above and also not counted among the 298:

| When | Level | BOB asks |
|---|---|---|
| Two parts need each other, or several stand in a ring | Mistake | Take one out to test it. What comes along? |
| A lower part calls the screen | Mistake | Who calls this at night, when no screen is open? |
| Others reach into the inside of a part | Mistake | This part allows five bicycles a day. Who keeps to that now? |
| Several parts write the same entry | Mistake | Who may change this? |
| The rules name the database or the web | Warning | Can you check this price without starting anything else? |
| Two parts always change together, and no arrow says so | Warning | The rule changes. How do you hear of the other place? |
| A part called "helpers" on which everything hangs | Warning | Say what it does, without the word "and" |
| A part that many use keeps changing its front | Warning | Nine others call this. What do they do on Monday? |
| A part only passes on what it gets | Suggestion | What does it hide? |
| The finest design stands on something that is bought or hardly used | Suggestion | Which part do customers come for? |

**The drawing.** Boxes for the parts, and all arrows show who knows whom. The learner chooses a change, and the boxes that have to be opened light up ("One change, lit boxes" in section 9). A second colour joins what has always changed together. What is a part of the code, a running program and a machine must look different, because beginners mix them up.

**Telling it first.** Before anything is cut, the learner tells one case in sentences: who does what with which thing, and with whom. BOB draws each sentence as a numbered arrow and lights them up one by one. One story is one way, without "if". What can go wrong is a copy of the story that turns off at step 3. Where the same word suddenly means something else, there is a place to cut. This suits the ticket lesson too, and all others.

## 11. What is often heard, and limits that were looked up

This began with the learner's list of links, read on 27 December 2026: two pages of GeeksforGeeks, a video of 44 minutes that lets one small app grow, a short one on eight concepts, and nine spoken walkthroughs by Hello Interview. The video of 44 minutes gave the most: the lesson on the basics is now told in parts and begins with one single tap. InterviewBit refuses to be read by a program, so that page is missing. The last six sentences in the table come from the four videos and the books of 28 December.

**Sentences that are too simple.** All of them are often heard, some of them in these sources. **(Call)** Each stands as a small box "One often hears" in the lesson where it comes up, because interviewers like to ask further just there.

| One often hears | What is right | Choice |
|---|---|---|
| "Always right, always there, able to bear a cut line: pick two" | Lines do break, so nobody can leave that out. While one is cut, you choose: refuse, or answer with what may be old. While it holds, you choose between waiting for all copies and being quick | 14 |
| "SQL is strict, and NoSQL is late" | It depends on the product, on its settings, and on whether you read from a copy | 1, 14 |
| "The same server each time, so the basket is safe" | Until that server stops | 31 |
| "The balancer takes away the weak point" | It is one itself, until there are two of them, or the provider runs it as several | 27, 28 |
| "The copy in the other region is our backup" | A wrong delete is copied as well | 28 |
| "One leader was elected, so there is only one" | The old one may not know it yet, and goes on writing. The store has to refuse it | 28 |
| "A full cache throws out what is oldest" | The rule for it decides. With Redis and the rule "noeviction", new data is refused instead* | 2 |
| "Redis Cluster works with a ring" | It has 16,384 fixed slots, and each machine holds some of them* | 11 |
| "The queue makes the pauses longer by itself" | With Amazon SQS the pause stays the same until your program changes it* | 13 |
| "robots.txt says how long a crawler has to wait" | The standard has no such line. Some sites write one all the same* | 15 |
| "A line both ways needs a balancer that only sees connections" | Balancers that read requests can carry them too. Amazon's does* | 3, 27 |
| "A signed link works only once" | It works for everybody who has it, as often as they like, until it ends* | 6 |
| "The browser's rules for other sites (CORS) keep strangers out" | They keep a stranger's page from reading the answer. A simple form is sent all the same, and other programs don't ask the browser* | 26, 31 |
| "The pass is signed, so nobody can read it" | The signature shows who made it and that nobody changed it. To hide what it says, it has to be encrypted | 31 |
| "With a queue, each job is done once" | It can come twice. Whoever does the job has to notice it | 4, 13 |
| "A number is a number" | JavaScript's usual numbers hold whole numbers exactly only up to 9,007,199,254,740,991*. Longer order numbers travel as text | 12, 26 |

**Limits that were looked up**, because they decide something in a lesson:

| What | Limit | Where it matters |
|---|---|---|
| One transaction in DynamoDB* | 100 changes and 4 MB | A message to a large group, chat |
| One message in Amazon SQS* | 1 MiB | The queue carries an address, and not the page. Older texts say 256 KB |
| One upload in parts to Amazon S3* | 10,000 parts of 5 MiB to 5 GiB | With parts of 10 MB, a file ends at 100 GB |
| Publish and subscribe in Redis* | At most once: who is away misses it | Chat and live comments also need something that keeps the message |

The lines with * were compared with the makers' own pages, the standard, or Mozilla's pages on browsers, on 27 and 28 December. So was the rule on cookies in section 9. They are looked up again when a lesson uses them.

**What has no lesson of its own (Call):** DNS comes up in part 1 of the basics, when the tap is followed. Containers belong to choice 16.

## 12. The shape of an API

BOB had one choice on this (26) and a handful of checks. Three of the four videos and one of the books are mostly about it. So part 3 of the basics is built around these eleven decisions, in this order. **(Call)** Whoever knows them can also draw the arrow "calls" in every other lesson with a reason.

| | What is decided | Options, when, and the price | What to press |
|---|---|---|---|
| 1 | Who calls? | Your own app, a partner, everybody. The further outside, the harder it is to change later | Open last year's app |
| 2 | Which things and which actions? | From what people want to do, not from the tables of the database | Count the calls for one wish |
| 3 | Does the caller wait for the result? | Yes, if it is quick. Else "received", with a place to ask how it stands, or news when it is done | The work takes ten minutes |
| 4 | In which style? | REST: for the web and for strangers, easy to cache, sometimes several trips. GraphQL: for many different screens, but the cost of a question and the rights need care. RPC: between your own programs, quick, and tied together | Open the fullest screen |
| 5 | May it be repeated? | Reading, replacing and deleting: yes. Adding and paying: only with a number from the caller | Lose the answer |
| 6 | What does a refusal say? | Whether the caller made a mistake (400 to 499) or you did (500 to 599), and whether trying again helps. Not signed in is 401, not allowed 403, gone 404. Too many is 429, and then waiting helps | Ask for something that is gone |
| 7 | How does a long list come? | In pieces with an upper limit. By page: one can jump, but entries slip. After the last one seen: nothing slips, and no jumping | Ask for a million at once |
| 8 | All or nothing? | What belongs together goes into one call that takes it for some minutes | Close the app halfway |
| 9 | Who is calling, and what may they do? | Choices 31 and 33. And each time: may this person have this very thing, and how much may they ask (15)? | Change the number in the address |
| 10 | How does it change? | Only add, and nothing that the caller must send, as long as possible. Else a new version beside the old one, with a date on which the old one ends, and somebody who watches who still uses it | Rename a field |
| 11 | How do others hear of news? | They ask now and then, a call to their server that is sent again until it says OK, a line that stays open, or a log in which each reader keeps its place | The receiver is away for an hour |

**JSON or a packed form?** JSON can be read by people and by everything. Packed forms with a fixed plan, such as Protobuf and Avro, are smaller, and nobody reads them without the plan. A beginner takes JSON, and the packed one where very much goes between their own programs. **(Call)** That is a line in decision 4 and no choice of its own.

**The three attacks that belong here** each have a check and a story: a stranger's page sends something in Lea's name, a comment is a program, and a name in the search box is a command to the database.
