# BOB: the checks

What BOB looks for when it judges a drawing, and how it says it. Draft of 27 December 2026, extended on the 28th, part of the [lesson design](2026-12-27-lessons-design.md). Nothing of this is built yet.

The 298 checks come from the system design course, 27 books, your own 25 cases, the 69 lessons in your Hello Interview folder, the lessons and newsletters in your AlgoMaster folder, the pages and videos on your list of links, and four more videos. Many appeared in several sources, and those were put together. All sentences are BOB's own.

## How BOB uses a check

1. **The need decides, not the list.** A check only counts when the question or the user's own answers call for it. A small tool with one server is right, and BOB says so.
2. **Seen or asked.** 28 checks have a star: parts and arrows show them, so BOB may mark them at once. All others can't be seen in a drawing. There BOB asks a question, and says how serious it can get: "Question, up to Critical". (Call)
3. **The level is the highest it may reach.** "Not if" lowers it or takes it away. Of the 298, 85 can be Critical, 128 a Mistake, 74 a Warning and 11 a Suggestion.
4. **Question, reason, repair, price.** First the question from the list, so the user can find it. Then what happens and why. Then what would repair it, and what that costs.
5. **At least one thing that is right, and at most five that are wrong or missing,** the worst first. The rest waits until these are settled.
6. **"Not needed, because ..." is an answer.** When the reason holds, the mark turns to Right, and the reason stays with the part.
7. **Only what the stage asks for.** What happens when a machine or a line stops belongs to stage 6, unless the question names it.
8. **Right gets a reason too.** "The queue is right here, because the mail may be late" teaches as much as a mistake.

A check never says that a product is wrong in general. It says what breaks, in this system, with these numbers.

## The checks


### Two people want the same thing (O)

Choices 5, 20 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| O1 | Two people can take the same thing, and the check and the write are two separate steps | Critical | Both read "free", and the last seat is sold twice | Two people press Buy in the same second. What does each of them read? | The write itself tests that it is free, or one worker does all the writing, one after the other | Course 19 p.19; DDIA p.323-326 |
| O2 | "Is it free?" is followed by adding a new row, in an ordinary transaction | Critical | A lock cannot hold a row that does not exist yet, so both bookings go in | What do you lock when nothing is there yet? | A unique rule in the database, or the strictest isolation | DDIA p.329-332 |
| O3 | A rule over several rows, such as "at least one doctor on call", with weak isolation | Critical | Each change is fine alone, and together they break the rule | Each of them changes another row. Who notices? | Strictest isolation, or the rows that were read are locked | DDIA p.327-329 |
| O4 | The words "it is in a transaction, so it is safe", without a level or a lock | Mistake | The usual level lets some of these races through | Which mix-ups does your level still allow? | The whole change is one statement | DDIA p.313-316 |
| O5 | A cache or a copy alone decides whether something is sold | Critical | An old or lost copy sells what is gone | The cache is a second behind. Who still says no? | Selling too many is allowed and repaired | Course 19 p.27-29; DDIA p.427-428; Hard Parts p.458 |
| O6 | A hold ends only when a job clears it away, or never | Mistake | The seat stays blocked for everybody, also when the job is late | The buyer walks away, and the job is late. When is the seat free again? | Whoever takes a seat treats an old hold as free | Course 23 p.9; HI Ticketmaster, Flash Sale |
| O7 | A database lock is kept while the buyer types or while another company answers | Warning | Others wait in line, and connections run out | How long is this locked when the buyer goes for a coffee? | The wait is a few thousandths of a second | DDIA p.334 |
| O8 | Several main databases accept writes, and there is a rule such as a unique name | Critical | Both sides say yes while they cannot reach each other | Two regions sell the last one while the line between them is cut. And then? | Each record has one home | DDIA p.241, 247-248 |
| O9 | Two people edit the same thing, and the later save simply wins | Critical | The work of one is gone, and nobody is told | Both press Save. Whose work disappears, and do they know? | Both versions are kept and shown | DDIA p.248-249; repair: Course 12 p.10 |
| O10 | A seat is held until a time, and the sale does not ask again whether the hold is still yours | Critical | A buyer who was only slow buys a seat that went to somebody else | Your program froze, the hold ran out, and now it wakes up. What stops it? | The sale is one write that only works while the seat is yours | DDIA p.390-400; Burns p.115-120 |
| O11 | A lock has no end time | Critical | Its owner dies, and nothing moves any more | Whoever holds the lock crashes. Who opens it? | The end of a transaction frees it | Burns p.114 |
| O12 | The latest clock time decides between two bookings or counts | Critical | A clock that is behind silently loses changes | Whose clock is it, and how wrong can it be? | Values that do not matter | DDIA p.386-388 |
| O13 | A timer or a late job frees, ends or cancels without looking at how things stand now | Critical | A seat that was just paid for goes on sale again | The alarm was set ten minutes ago. What may have happened since? | The write itself asks for the state it expects | HI Flash Sale, Online Auction |
| O14 | The write says "only if it is free", changes nothing, or only three of the four nights, and the next step runs anyway | Critical | A ticket is printed for a seat that was never taken | Your write found no free seat. What runs next? | The next step only runs when all rows were really changed. Else all go back | HI Dealing with Contention; Senior course |
| O15 | The number left is guarded, but each buyer picks a certain seat | Critical | The number is right, and two people own seat 7 | Twenty are left, and both pick the same one. What says no? | All are alike, or the row of each seat is only taken while it is free | HI Dealing with Contention |
| O16 | A lock is given back without asking whose it is now | Critical | A slow worker takes away the lock of the next one | Yours ran out, and Ben has it. What do you delete when you are done? | The store refuses writes of old owners | HI Redis |
| O17 | A closing time is judged when the request is worked on, not when it came | Critical | A bid made in time loses, because the line was long | It reached you one second before the end, and its turn came five seconds after. Does it count? | The time of arrival is written down at the door | HI Online Auction |
| O18 | One server owns a game or a text, another takes over, and the store still accepts what the old one writes | Critical | Two versions grow apart | The server you replaced is still running. What refuses its next save? | The store checks a number that rises with each owner | HI Online Chess, Google Docs |
| O19 | Changes to a shared text travel as positions and are applied as they come | Critical | Lea deletes letter 9 while Tom types before it, and the wrong letter goes | What stood at position 9 when Lea pressed the key? | Only one person writes at a time | HI Google Docs |
| O20 | One step locks several things in the order in which people chose them | Warning | Two wait for each other, and one of them is thrown out | Ann takes seats 4 and 5, and Ben 5 and 4. Who waits for whom? | Always locked in the same order, and tried again | HI Dealing with Contention, Local Delivery |
| O21 | A total or an average is read, worked out in the program and written back | Mistake | Two at once, and one of them is not counted | Two reviews arrive together. How many does the page show? | One step in the database does the adding | HI Yelp |
| O22 | A hold or a lock ends sooner than the time somebody has to answer | Mistake | A second offer goes out while the first one is still open | Ravi has ten seconds to say yes, and the hold ends after five. Who else can ask him? | Two open offers do no harm | HI Uber (video) |
| O23 | Two people each save their yes and then look for the other's, on a copy that may lag | Critical | Both hear "not yet", and the match is never made | Both tap in the same second. Who notices? | Both answers lie in one record that is changed in one step, or a later job finds what was missed | HI Tinder (video) |
| O24 | One wish needs several calls from the app, and only all of them together make sense | Critical | Two of four seats stay taken, and the other two are not | The phone dies after the second call. What is left? | Each call is useful alone, or what was taken ends by itself | Web API p.168, 170-171 |
| O25 | Half-finished forms lie among the real entries | Mistake | Reports count what nobody confirmed | Who else reads this row before the last click? | Each has a mark, every reader knows what it means, and old ones are cleared away. A held seat counts as taken | Fowler p.110-111 |
| O26 | How long something lasts is measured with the clock that tells the time of day | Warning | A hold ends too early or too late when that clock is set right | The clock goes back by a minute. How old is the hold now? | Several machines must know the end, and a minute more or less does no harm | Thinking p.55; Coulouris p.618 |
| O27 | One save covers many things that no rule ties together | Warning | People who change different things refuse each other | Which rule breaks when these two are saved apart? | Few people change it at the same time | Learning DDD p.115-118 |

### Money (M)

Choices 12, 13 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| M1 | Buying or paying has no number that marks the request | Critical | The answer gets lost, the phone sends again, and the card is charged twice | The reply is lost and the phone asks again. How do you know it is the same purchase? | Repeating it does no harm | Course 19 p.16, 23 p.21; DDIA p.312, 358-359 |
| M2 | The number is there, but the database does not enforce that it is unique, or it is noted apart from the work | Critical | Two repeats at the same moment both pass, or a crash leaves the number without the work | Both arrive before either is saved. What stops one? And if it dies between the number and the work? | One worker does all the writing, and saves both in one step | Course 19 p.18; the crash: own thought, beside Click |
| M3 | Each new try at the payment company gets a new number | Critical | The company sees two orders and charges both | How does the payment company see that this is the second try? | The call only reads | Course 23 p.23 |
| M4 | Only a greyed-out button stops a second purchase | Mistake | Another tab or program gets past it | What if the request does not come from your button? | Nothing is bought | Course 19 p.15 |
| M5 | Own records are never compared with those of the payment company | Mistake | Somebody paid and has no ticket, and nobody sees it | One message gets lost. Who notices, and when? | No money is involved | Course 23 p.14 |
| M6 | The browser coming back is the only sign that the payment worked | Critical | A closed tab loses the order | The phone dies right after paying. What tells you? |  | Course 23 p.13-14 |
| M7 | Card numbers pass through or lie in the own system | Critical | A leak, and heavy duties for whoever holds them | Which of your boxes sees the card number? | The company is certified for it | Course 23 p.9-12 |
| M8 | A balance is overwritten without a list of movements | Mistake | Nobody can say how it came about | A customer disputes it. What do you show them? | Points in a game | Course 23 p.9, 24 p.21 |
| M9 | The receiver gets the money before the sender has paid | Critical | They spend it before it can be taken back | Taking the money fails, but giving it worked. Can you get it back? |  | Course 24 p.14 |
| M10 | The app itself says a value that decides something: a price, a score, a distance, a time | Critical | People cheat | Who may send you this number? | The sender is your own server | Course 22 p.7, 23 p.12-13; HI Uber, Strava |
| M11 | Amounts are kept as numbers with a floating point | Mistake | Small errors add up | Is ten times ten cents exactly one euro here? |  | Course 23 p.6 |
| M12 | No answer from the payment company is treated as "it failed" | Critical | It did work: the buyer paid and lost the seat, or pays twice | You heard nothing. Do you know that it failed? | The call only reads | Own cases E44, E59 |
| M13 | The number of a request is made on the server, not where the buyer clicks | Mistake | A second click looks like a new purchase | Where is this number born? | It follows from the content, and nobody may buy the same twice | DDIA p.587-590; Senior course |
| M14 | The address that hears "paid" believes everybody who calls it | Critical | A stranger calls it, or sends an old true message again, and gets goods for nothing | Somebody finds this address. What stops a false "paid", and yesterday's? | The receiver checks the signature and the time, and takes each event only once | Own thought, beside Course 23; AM Real-Time Communication |
| M15 | The number of a request is made only from who wants what | Mistake | A second order that is meant gets refused | Kofi books the same room again for May. What does he hear? | One for each person is the rule | Senior course |
| M16 | At the moment of paying, the price is worked out again, and nobody compares it with the one that was shown | Mistake | Somebody pays more than they saw | It said 90, and then many wanted it. What is taken from the card? | The price is held for some minutes, or the new one is confirmed | Own thought, beside Senior course |
| M17 | A step that takes something back comes twice, or for a step that never happened | Critical | Stock or money is given back that was never taken | Ines's order failed before anybody touched the shelf. What does "put it back" add? | Each taking back first looks whether its step happened, and works once | Thinking p.129-132 |

### Data that must not be lost (L)

Choices 1, 13, 19, 34 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| L1* | There is one copy of data that must not be lost | Critical | The disk dies, and it is gone | Where else is this row? | It can be built again | Course Growth p.7-9, 12 p.8 |
| L2* | A cache, a search index or another memory is the only home of important data | Critical | A restart can empty it, and when it is full it throws something out or takes nothing new | What is left after a restart? | It can be filled again from a log or database | Course Growth p.11, 24 p.38; HI Redis, Elasticsearch; GfG |
| L3 | Copies of the database are there, but no backup | Critical | A wrong delete is copied everywhere | Somebody deletes a table by mistake. What do you go back to? | The data may be lost | DDIA p.222 |
| L4 | Orders or bookings are confirmed before a second machine has them | Critical | The machine dies, and confirmed orders vanish | It said "OK" and burned down a second later. Where is the order? | Losing a moment is allowed, and that is said | Course 16 p.27, 31; DDIA p.225-230 |
| L5 | Every copy must confirm each write | Warning | One slow machine stops all saving | One copy restarts. Can anybody save? | Stopping is better than losing, and that is said | DDIA p.224-225 |
| L6* | Two stores are changed one after the other, and nothing ties them together | Critical | The program dies in between, and they disagree | It dies after the first write. What is true now? | Both lie in one transaction | Course 24 p.6; DDIA p.292-293, 309-310 |
| L7 | The progress of a task with several steps, or a wait of days, lies only in memory | Critical | After a restart nobody can finish it or undo it | It restarts in the middle. Where was it? | A workflow engine keeps it | Course 24 p.12; HI Temporal |
| L8 | What came in is thrown away after it was counted or read | Mistake | A mistake in that step can never be repaired | Last week was counted wrongly. From what do you count again? | Nobody bills or decides by it, or it can be fetched again, quickly and unchanged | Course 18 p.8; HI Web Crawler (video) |
| L9* | Something is saved, and the message about it is sent as a second step | Critical | A crash in between: the order is there, and nobody hears of it | It dies between these two arrows. What exists now? | Losing some is allowed | Events p.82; DDIA p.526, 532 |
| L10 | Data for another company's service is not saved before it is sent | Critical | It is lost while they are down | They are down for an hour. Where does it wait? | It may be lost | Cloud native p.187-188 |
| L11 | Originals are deleted before all the work on them is confirmed | Critical | A second run has nothing to work on | The night's work dies halfway. From what do you start again? | Copies lie elsewhere | Burns p.154 |
| L12 | A function or worker keeps its totals only in memory | Critical | They start at zero after each stop | What is left when it is stopped now? | A cache that may vanish, or they are built again fast enough from what is kept | Events p.169, 178; Kafka Streams p.203-206 |
| L13 | The need says "works without a signal", and each step calls the server | Critical | A run through the forest is not there afterwards | No signal for an hour. Where is it written down? | Only used with a connection | HI Strava |
| L14 | Data moves to a new store by one copy and a switch, while people keep writing | Critical | What changed during the copy is lost | An address changes in the middle of the copy. Where does it end up? | Writing may stop for that time | HI Change Data Capture, Scaling Writes |
| L15 | News goes to the other screens before it is saved | Critical | After a crash, both saw a move that is gone | They have seen it. What if your server stops now? | It is only "is typing" or a mouse pointer | HI Online Chess, WhatsApp |
| L16 | "Saved" is the answer when the change only waits in a queue | Mistake | It is refused later, and nobody says so | A minute later it is refused. What does Omar see? | The page says "received", and the result follows | HI Scaling Writes |
| L17 | A search index has no way to be filled again | Mistake | After a loss, old things are not found | The index is empty today. What fills it? | It is built from the main store or a kept log | HI Elasticsearch, Yelp |
| L18 | The state of a task is saved, but nothing looks for tasks that stand still | Critical | Paid and never sent, and nobody asks about it | The server stopped after step one. Who goes on with this order? | A tool for long processes does it | HI Multi-step Processes, Payment System |
| L19 | Several stores are backed up at different moments | Mistake | After putting them back, there are payments without an order | You put all of them back. What does Sunday's order look like in each? | The others can be built again from one of them | Own thought, beside Coulouris p.631-632 |

### Queues and messages (Q)

Choices 4, 13, 20, 22 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| Q1 | A message that must arrive goes through a channel that keeps nothing | Critical | Whoever is not listening never gets it | Nobody listens for a minute. Where is the message? | Only the newest value counts, or it is saved first and gaps can be fetched | Course 14 p.21; HI Redis, WhatsApp |
| Q2 | Somebody who is offline has no place where messages wait | Critical | Messages vanish | Their phone is off. Where does it wait? | Messages are meant to vanish | Course 9 p.3, 15 |
| Q3 | A message is ticked off, or its number noted as seen, before its work is done | Critical | A crash in between skips the work for good | It dies right after ticking it off. Who does the work? | A loss is allowed | Course 16 p.35, 18 p.24; HI Notification System |
| Q4 | A message can come twice, and nothing notices it | Mistake | Two mails, two charges, a total that is too high | The same message comes twice. What happens the second time? | Doing it twice does no harm, or the number is saved in one step with the work | Course 7 p.11-12, 16 p.35, 18 p.25; DDIA p.358-359; HI Flink, Notification System; Cachin p.59-61 |
| Q5* | One queue feeds two readers that both need everything | Mistake | Each gets only a part | Can a new team read what happened last week? | A queue for each reader | Course 16 p.4-6 |
| Q6 | Order matters, and nothing keeps what belongs together in one line | Mistake | Changes are applied the wrong way round | What keeps one person's events in order? | Order does not matter | Course 16 p.6 |
| Q7 | A failed call or job is tried again at once and without end | Warning | The other side cannot recover, and the callers get stuck | The other side is down for an hour. What do your tries do? | Waits that grow, with some chance in them, and an end | Course 23 p.19-21; HI Networking Essentials; AM Reliability |
| Q8* | Mail, text messages and push share one queue or the same workers | Warning | One provider is down, and everything waits | Text messages are down. Do mails still go out? | Very few messages | Course 7 p.10; HI Notification System |
| Q9 | More workers than parts of the log | Suggestion | The extra ones have nothing to do | What does the extra worker read? | They stand by | Course 16 p.8 |
| Q10 | An email or a charge is sent inside a transaction that can be tried again | Mistake | It goes out twice, or for something that was undone | What can an undo not take back? | The receiver notices doubles | DDIA p.312, 354 |
| Q11 | One message that can never succeed, or takes very long, blocks all behind it | Critical | Everything waits, and then runs out of time | Message 60 never works, or takes ten minutes. What happens to number 61? | The order is truly required, and an alarm rings | Serverless p.177-178; HI Uber (video) |
| Q12* | Failed messages have no place to go, or nobody looks there | Mistake | Work vanishes in silence | Who finds it tomorrow? | They may be lost | Serverless p.178-181; DDIA p.519 |
| Q13 | Messages are kept for less time than a repair can take | Critical | They are gone before anybody read them | How long may the reader be down? | They are also kept elsewhere | Serverless p.165, 177 |
| Q14 | Nobody sees how far a reader is behind | Warning | People look at old data for hours | How would you know that it fell behind? | Night jobs | Serverless p.192; DDIA p.523 |
| Q15 | More arrives than can be done, all day long | Mistake | The queue only grows | How long for one, and how often does one come? | A short burst | Burns p.132-133 |
| Q16 | A queue has no largest size and no rule for "full" | Warning | Work gets old, or is lost | Twice as much comes in for an hour. And then? | Short bursts with an upper limit | Software Architectures p.255, 275 |
| Q17 | Urgent and bulk work share one line | Warning | A login code arrives after the campaign | A campaign to 20 million started. Where is my login code? | All are equally urgent | Own cases 7, E41 |
| Q18 | Doing old messages again sends mails or payments again, or adds to a total that has them already | Critical | Customers get last month's mails | You run last month again. Who hears from you? | The receiver notices doubles, and totals start at zero again | Events p.124-125, 143, 234; Kafka Streams p.400-402 |
| Q19 | "Exactly once" of a tool is trusted for mails and payments | Mistake | It counts only inside the tool | After a restart, what happens twice outside of it? | The other side remembers the number | DDIA p.550-552 |
| Q20 | A message only says "number 7 changed", and everybody asks back | Warning | When the sender is down, all readers stand still | What can the reader do when you are down? | Large or secret content | Serverless p.70; Events p.64 |
| Q21 | Two services copy each other's changes | Critical | One change runs in circles | Follow one change. Where does it stop? | Only one direction | Serverless p.243-244 |
| Q22 | A screen that was away does not ask for what it missed | Critical | Ten seconds in a tunnel leave a hole that nobody sees | The line comes back. Who knows the last thing you got? | Only the newest value counts, and it is sent again on return | HI WhatsApp, Live Comments, Real-time Updates; AM Real-Time Communication |
| Q23 | Mails or payments start because a column in a table changed | Critical | A repair of old rows writes to everybody again | You repair 4,000 old orders tonight. Who gets a mail? | The reader only keeps a copy | HI Change Data Capture |
| Q24 | A job takes longer than the queue keeps it hidden, and the claim is not renewed | Mistake | A second worker starts the same job | The queue hides a job for one minute, and this one takes six. What happens in minute two? | Twice does no harm | HI Job Scheduler, Long Running Tasks |
| Q25 | The next repeat is planned only when this one went well | Mistake | One failure ends the whole series | Today's run dies. Who plans tomorrow's? | Something else does the planning | Own thought, beside HI Job Scheduler |
| Q26 | A process of many steps is changed while some are halfway through | Mistake | They stop, or skip the new step | Which steps does an order of yesterday follow? | The old version ends what it began | HI Multi-step Processes |
| Q27 | One waiting place for each person, emptied by the first device that confirms | Mistake | The laptop never gets what the phone got | Her laptop was closed all week. What does it receive? | One device for each person | HI WhatsApp |
| Q28 | Events are counted in the hour in which they arrive, or left out because they are late | Mistake | A late report changes the wrong day, or is lost | Monday's click arrives on Tuesday. Which day does it count for, if any? | Only the load of this moment counts, or a later run repairs it | HI Ad Click Aggregator, Flink; left out: own thought, beside HI Top-K (video) |
| Q29 | A rule "not at night" throws the message away | Mistake | The reminder never comes, and nobody can say why | Where is the message of 23:00 at nine in the morning? | It is worth nothing later | Own thought, beside HI Notification System |
| Q30 | After a stop, the line is worked off oldest first, with little strength to spare | Warning | The page stays old long after the repair | Ten minutes of stop, and 80 percent busy on a normal day. When is it up to date? | Late does no harm | HI Metrics Monitoring, Scaling Writes |
| Q31 | The answer of another company has to reach the very server that asked | Mistake | It lands on another one and is lost | The server that asked was replaced. Who takes the answer? | The state lies in the database, under the number of the order | HI Multi-step Processes |
| Q32 | A vote, a like or a comment is added each time it arrives, and a repeat is not noticed | Mistake | One tap on a weak line counts four times | The answer gets lost, and Lea taps again. How many are there? | Only one is possible for each person and thing, or each tap has a number that counts once, or doubles are welcome | Click |
| Q33 | A repeated request is judged by how things stand now, before anybody asks whether it was already done | Mistake | It was accepted, the answer got lost, and the second try hears "closed" | Saved at 11:59, sent again at 12:01. What is Ada told? | Nothing that decides it can change in between | Click |
| Q34 | The queue carries the whole page or file | Warning | Above a certain size it is refused, and below that it is slow and dear | How big can the biggest thing in this arrow get? | All of them are small | HI Web Crawler (video) |
| Q35 | Jobs that must wait for one outside address stand in the same line as all others | Warning | The workers pick them up and put them back, and little gets done | The next 500 jobs are for one site that allows one call a second. What do ten workers do? | There are few jobs for each address | HI Web Crawler (video) |
| Q36 | A request that should only read also changes something | Mistake | A preview or a second try orders or deletes | A program opens every link on this page. What is different afterwards? | It only counts something harmless | API course; the preview: own thought |
| Q37 | A late report is written over a newer one | Mistake | "Read" falls back to "delivered" | The older report comes last. What does the screen show? | The state can only go forward | Senior course |
| Q38 | A new device is promised old messages that the server has deleted or can't read | Mistake | It opens empty | Where does last week come from? | Another device or a backup gives them | Senior course |
| Q39 | Two streams that belong together are divided by different keys, or into different numbers of parts | Mistake | Pairs are never found. With different keys, no error tells you | The payment lies with worker 2. Where is its order? | One side is small, and every worker has all of it | Kafka Streams p.140-142 |
| Q40 | A reader remembers the highest number it has seen, while many write at once | Mistake | An entry with a lower number that is saved a little later is never read | Number 41 appears after number 42. Who fetches it? | Only one writes, or the numbers follow the order of saving | Learning DDD p.158-160 |
| Q41 | Each writer's messages keep their order, but an answer can overtake its question | Warning | Somebody reads "yes, at eight" before anybody asked | Omar answers Lea. What if his words reach Kim first? | Each message can be understood alone | Coulouris p.670-671 |
| Q42 | Whoever is called by another company does all the work before it answers | Warning | The caller stops waiting and calls again | How long does the other side wait, and how long do you need? | It saves the call, says OK, and works afterwards. Or the work takes much less time than that | Web API p.206 |

### Waiting and speed (W)

Choices 3, 4, 9, 23 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| W1 | A slow job or another company's service sits inside the request | Mistake | The user waits, and fails when it fails | It takes 30 seconds. What does the user see? | The result is needed now, and it is fast | Course 7 p.8-10, 11 p.9, 23 p.16 |
| W2 | News must be there quickly, and the page only asks now and then | Mistake | It comes late, and most questions are for nothing | How does the server speak first? | A delay of seconds is fine, or a short wait for one result | Course 9 p.3-6; HI Real-time Updates |
| W3 | There are several servers with open lines, and none knows who sits where | Mistake | Messages do not reach the friend, the other player or the second writer | You are on server 1. On which one is your friend? | One server | Course 9 p.5, 13-14; HI WhatsApp, Online Chess |
| W4 | A list is gathered from everybody at the moment of opening, and people follow many | Mistake | Opening it is slow | What does one refresh cost? | Few to follow | Course 8 p.8 |
| W5 | Each post is written to all followers, also for very well known people | Warning | The workers fall behind | The author has ten million followers. How many writes is that? | The number of followers is limited | Course 8 p.8 |
| W6 | A call to another service has no time limit | Warning | The caller waits for ever, and those behind it too | It never answers. What does the screen show? |  | Sommerville p.331-332; Cloud native p.83; DDIA p.372-376 |
| W7 | A service that keeps failing is asked again and again | Warning | It cannot recover, and the callers get stuck | Why knock again when nobody answers? | The work waits in a queue | Cloud native p.85-86; DDIA p.62 |
| W8* | One request goes through a long row of services | Warning | Each adds time, and one that is down stops all | The last box is down. What still works? | Short and rare | Hard Parts p.321-324; Software Architectures p.274 |
| W9 | A part that is only nice to have can stop the whole | Mistake | No suggestions, so no purchase | Without this box, what can the user still do? What could stand there in its place? | It is what they asked for | Software Architectures p.251; Hard Parts p.557; AM Single Point of Failure |
| W10 | "Fast" has no number, or only an average | Warning | The slowest visits stay unseen, often those of the best customers | How long does one in a hundred wait? |  | DDIA p.64-66 |
| W11 | A queue stands in a way that has a time limit | Mistake | At the busiest moment, an order waits behind all the others | 50,000 are waiting. How old is the price when mine is next? | "Received, the answer follows" is enough | HI Robinhood, Key Technologies |
| W12 | Nobody checks whether a quiet open line is still alive | Mistake | The app says "connected", and nothing arrives | The phone lost its signal without a goodbye. When do you find out? | Late does no harm | HI WhatsApp, Real-time Updates |
| W13 | Something has to end at a time, and only a request makes the server look | Mistake | The game never ends when both sit still | Nobody presses anything. Who says that the time is over? | It is judged correctly at the next look | HI Online Chess |
| W14 | An answer needed in seconds is asked for by a phone notification alone | Mistake | The driver sees it late or never | It arrives 40 seconds late. Who knows? | The next one is asked when no answer comes in time, and a late yes is refused | Own thought, beside HI Uber |
| W15 | All screens connect again at the same moment after a restart | Warning | The new servers fall under the rush | You restart a server with 300,000 lines. When do they come back? | Few users | HI Real-time Updates, WhatsApp |
| W16 | Each message of one very busy room goes to every viewer | Warning | It scrolls faster than anyone can read | 900 comments a second and a million viewers. How many sends are that, and who reads them? | Every message matters | HI Live Comments |
| W17 | The page asks once for a list, and once more for each entry | Warning | 50 entries cost 51 trips | How many questions does one opening of this page send? | They come in one go, or there are few | HI API Design |
| W18 | Users live far from the only place, and it has to be fast for them | Warning | Each trip costs them time | The buyer is in Sydney, the server in Frankfurt. How long do four trips take? | One country, or slow is fine | HI Networking Essentials, Numbers to Know |
| W19 | Live speech or a fast game uses a line that sends lost pieces again and keeps the order | Mistake | One lost piece holds back all newer ones, and the talk stutters | One piece of Lea's voice is lost. Should the newer ones wait for it? | Every piece counts, as in a chat | AM TCP vs UDP |
| W20 | The number of workers, or of lines to the database, has no sum behind it | Warning | A slower database fills them all, and others wait behind them | The database takes five times as long. How many requests are inside at once? | The sum still shows room when the database is slow | AM Latency vs Throughput |
| W21 | Only the server speaks, but the line is open in both directions | Suggestion | More to run than with a one-way stream | What does the page send up this line? | It types or moves often, or the line is there for something else | AM Real-Time Communication |
| W22 | The tries and the pauses between them last longer than anybody waits | Warning | The wheel turns for a minute, over a part that is dead | Add up all tries and pauses. Is somebody still there? | Nobody waits for it | Click |
| W23 | The time needed is worked out from the speed of your own connection, but somebody else allows only so many calls | Mistake | No number of machines makes it in time | One site has a million pages and allows one a second. When are you done? | The sum was made for the slowest step, or there is no deadline | HI Web Crawler (video); the sum: own thought |
| W24 | Each "online" and "offline" is told to all contacts | Warning | A flood of news that nobody reads | Who has this name on the screen right now? | Only open screens hear of it, or everybody has few contacts | HI WhatsApp (video) |
| W25 | Slow callers keep a worker busy while they send or fetch | Mistake | Weak phones take all workers, and the machines have nothing to do | 300 people send photos over a bad line. Who is free for number 301? | The way in takes over the whole request and the whole answer, or waiting costs no worker | Decision p.171 |

### Caches and copies (C)

Choices 2, 19, 24, 25 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| C1 | The page after saving reads from a copy | Mistake | The user's own change seems lost, and they send it again | You save and load the page again. Which copy answers? | Only others look at it | DDIA p.234-235 |
| C2 | Each reload can go to another copy | Warning | A comment appears and is gone again | Two reloads reach two copies. What if one is behind? | Data that never changes | DDIA p.236-237 |
| C3 | What is cached has no end and nobody renews it | Warning | Old pages, and a full memory | The row changed. Who tells the cache? | The value never changes, and all of them fit in memory | Course Growth p.12, 12 p.15 |
| C4* | One cache stands before a database that cannot do without it | Warning | It dies, and the database gets everything at once | The cache is gone. Who answers now? | The database can bear it | Course Growth p.12; SE at Google p.555-556; Burns p.76-77 |
| C5* | The program writes to the database and then to the search index or cache itself | Mistake | One of the two fails, and they stay different | The second write fails. Who repairs it? | A log or the database itself feeds the second | DDIA p.525-527 |
| C6 | A much-read entry runs out, or the job that fills it fails, and all ask the database at once | Warning | The database gets a burst | It runs out at 18,000 reads a second. How many reach the database? | Little traffic, or one asks and the others get the old answer meanwhile | Own cases E11, E36; HI Scaling Reads, Caching; HI Top-K (video) |
| C7 | The name of a cached page leaves out the user or the language | Critical | Somebody sees the page of another | Who else gets this copy? | It is the same for all | Burns p.82-84 |
| C8 | A slow reader can put the old value back after the cache was cleared | Mistake | The old price stays for hours | Ola read just before Ben saved. What does Ola put into the cache? | Entries end soon, and that age is allowed | HI Scaling Reads |
| C9 | A cache, a CDN or a browser keeps a thing longer than it is valid | Critical | A post that was taken back can still be read | The owner took it back. Which box still gives it out? | Nothing is ever taken back | HI Bitly, Scaling Reads |
| C10 | The need names a largest age, and all the waits together are longer | Critical | "At most one minute old" is broken while every part works | Add up the waits from the source to the screen. What is the worst case? | No age was promised | HI News Aggregator, FB Post Search |
| C11 | A list that grows at the top is handed out by page number | Mistake | Posts come twice or not at all | Five new posts come between page 1 and page 2. What is on page 2? | The list stands still | HI News Aggregator, FB News Feed |
| C12 | Lists made ahead still hold what was deleted, changed, blocked or left | Critical | People see what they must not see, or what no longer fits | Mira blocks Jonas after his post reached her list. What does she see? | It is checked again when shown | HI Scaling Reads, Tinder; HI Tinder, Twitter (video) |
| C13 | A name is copied into many rows, and it can change | Warning | The old and the new one stand side by side | Lea changes her name. How many rows change, and what if it stops halfway? | The copy shows how things were on that day | HI Data Modeling |
| C14 | A copy that is fed by messages is never compared with its source | Warning | One lost change stays wrong for good | One change never arrives. When does anybody notice? | The copy is built anew from time to time | HI Dropbox, Ad Click Aggregator |
| C15 | Each viewer's signed address is an entry of its own in the CDN | Warning | Nearly every play goes to the origin | 10,000 people play one song. How many copies lie in the CDN? | The CDN checks the signature and leaves it out of the name | Own thought, beside Senior course |
| C16 | Two lists that were changed apart are joined by keeping all that is in either | Mistake | What was deleted comes back | Ravi took the eggs off the list while he had no signal. Are they back after the joining? | What was deleted is noted too, until every device has heard of it | Coulouris p.820; Thinking p.223 |
| C17 | Something is only right as long as one single program writes it | Warning | A nightly import comes, and the cache or a total is wrong without a sign | A second program changes this table tonight. What is still right? | The database itself keeps the rule, or tells the cache of each change | Effective p.67-68 |

### Growth (G)

Choices 7, 11, 21, 30 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| G1* | There is one server, and nothing shares the load | Warning | It is full or down, and so is everything | Who sends people to one that works? | Said to be the first step | Course Growth p.1-7 |
| G2 | A server keeps who is signed in, or files, for itself | Warning | The next request reaches another one, and the user is signed out. Always sending them to the same one helps only until it dies or the number of servers changes | The next request goes to another server. What does it know? | Servers with open lines, and something finds them | Course Growth p.15-18; AM Load Balancers |
| G3* | Nearly all is reading, and all of it goes to the database | Warning | It becomes slow as soon as many come | How often is the same row read? | A sum shows that one database with indexes, or copies for reading, can do it | Course Growth p.11, 5 p.11; HI Numbers to Know, Scaling Reads |
| G4 | The machine for a new entry is picked by time or by a rising number | Warning | All that is new lands on one machine | Where does everything of this minute go? | Little is written, or time only divides the files of one machine | DDIA p.281-282; HI Time Series Databases |
| G5 | The data is divided by something with few or very unequal values | Warning | One machine is full while others sleep | How many different values are there, and how equal are they? | Customers are kept apart on purpose | DDIA p.279-280 |
| G6 | One person or thing can be far busier than the rest, and nothing is said about it | Warning | Its machine fails first. Copies help when it is read much. When it is written much, it has to be split, and then each reading gathers the parts | One concert gets half of all requests. On which machine? | All are equally busy | Course Growth p.26-27, 18 p.30; DDIA p.287-288; HI Distributed Cache, Scaling Writes; Click |
| G7 | The machine is chosen by the remainder of a division by their number | Warning | One more machine moves most of the data, or sends most users to another server | Four become five. What moves? | The number never changes | Course 2 p.1-3; DDIA p.283; AM Consistent Hashing, Load Balancers |
| G8 | The main question has to visit every part | Warning | The slowest part decides. With 30 parts, each slow once in 100 times, one page in four is slow | Which part answers this screen? | Rare, or its answer is made ahead | DDIA p.293-294; HI Sharding; AM Latency vs Throughput |
| G9 | The data is divided although one machine is enough | Suggestion | Much more to run, and nothing gained | Which number forced you to do this? | The law, or customers who must be kept apart | DDIA p.277-279; Course 13 p.29 |
| G10* | Reports read the database that users work with | Warning | Everybody waits while a report runs | Who else uses this disk now? | Little data | DDIA p.160-161 |
| G11 | Many copies of a service, each with its own lines to one database | Warning | The database has no lines left | At the busiest hour, how many lines are open? | Few copies | Hard Parts p.215-222 |
| G12 | One visitor may ask as often as they like | Warning | One of them slows all | Somebody asks a thousand times more. Who suffers? | Only own programs call | Software Architectures p.274, 276 |
| G13* | Parts that no need calls for | Suggestion | They cost and can fail | Which need breaks when you take this away? | Growth that was named | Architecture intro p.4-5, 16-17 |
| G14 | A large table is searched or sorted by something that has no index | Mistake | Each request reads every row | 20 orders are wanted out of 50 million. How many rows are read? | A small table, or a report once a day | HI Database Indexing, PostgreSQL |
| G15 | Words are found by reading every text | Warning | Search gets slower with each post | To find one word, how many texts are opened? | Other filters leave only a few | HI FB Post Search, Yelp |
| G16 | Lists of a word are cut to the best few, but everything must be findable | Mistake | An old post is never found again | A common word, and a post from years ago. Where is it? | Only the best were promised | Own thought, beside HI FB Post Search |
| G17 | A list of the best is put together from parts, while one item lies on several of them | Mistake | A song that is second everywhere is left out | Its plays lie on four machines. Who adds them up before the list is made? | Each item lies on one part | HI Top K |
| G18 | Averages, percentiles or numbers of different people are added up from parts | Mistake | Somebody who came twice is counted twice | Lena came in two different minutes. How many visitors had the hour? | Sums, smallest and largest, or each part keeps something that can be joined correctly | HI Metrics Monitoring, Data Structures for Big Data |
| G19 | One group, such as a room or a device, grows for ever in one place | Warning | The busiest room gets slow | How big is the busiest room in three years? | Old entries go away | HI Cassandra |
| G20 | A list that can grow is sent whole, or as long as the caller wants | Warning | The screen of the best customer stands still | This shop has 80,000 orders. What comes back? | It can't grow | HI API Design; API course |
| G21 | What changes all the time is kept in the store for locks and settings | Warning | It falls behind, and the locks with it | All connect again at once. How many writes a second does it get? | Only servers and settings | HI ZooKeeper |
| G22 | An index answers no question of the system | Suggestion | Each write costs more | Which question does this index answer? | Few writes | HI Database Indexing |
| G23 | A part is chosen with a slogan, such as "it scales" | Suggestion | A need that it can't meet shows up late | Which of your needs does it meet, and by what? | The reason names a need | HI Key Technologies, Data Modeling |
| G24 | An average or a sum over many rows is worked out for each visitor | Warning | What is most popular loads slowest | A shop has 40,000 ratings. How many are read to show "4.6"? | Few rows | HI Yelp, Metrics Monitoring |
| G25 | More machines on demand are the only answer to a sudden rush | Mistake | They are ready when it is over | All send in the last minute. When does the new machine help? | Started ahead, or the work can wait in a queue | HI LeetCode, Scaling Writes |
| G26 | Open lines or very unequal jobs are dealt out by turns | Warning | One server collects the long ones while others have little to do | Server A holds 500 open lines, and B holds 20. Who gets the next one? | Short requests that are alike | AM Load Balancers |
| G27 | A ring gives each machine only a few places | Warning | The shares are unequal, and the work of a dead one falls on one neighbour | B stops. Who gets its work, and how much of it? | Fixed slots, or a table | AM Consistent Hashing, Load Balancers |
| G28 | Several balancers all send to the server that looks least busy | Warning | All of them run to the same one, and then to the next | Three balancers read the same number. Where do they send? | Each picks two by chance and takes the less busy of them | AM Load Balancers |
| G29 | One transaction writes a row for each member of a group | Mistake | Above the limit of the store, large groups can't write any more | 80 members with three devices each. How many rows is that, and how many are allowed? | The largest group stays below the limit, or the store has none | HI WhatsApp (video); the limit: Amazon's page on DynamoDB |
| G30 | Servers are taken away at a quiet hour, or for a new version, while they still hold lines or jobs | Mistake | Work breaks off in the middle | It is switched off halfway through a job. Who ends it? | They get nothing new and end what they have, or another one takes over and twice does no harm | Own thought, beside GfG |
| G31 | Words are cut in one way when saving, and in another when searching | Mistake | It is there, and nobody finds it | It was saved as "Berlin!". What is looked up for "berlin"? | Both go through the same step | Own thought, beside HI FB Post Search (video) |

### When something fails (X)

Choices 13, 17, 32 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| X1* | All, or the main action, goes through one thing, such as a box, the DNS or the store for keys | Critical | It stops, and everything stops | Cross it out. Who still gets an answer? | No need asks for staying up, it is said to be a first sketch or a small tool, or its provider runs it as several | DDIA p.67; Sommerville p.181-182; AM Single Point of Failure |
| X2 | There are spare servers, but nothing notices a dead one, only looks whether its door is open, or gives it up as soon as it is slow | Mistake | The spare sleeps while users get errors. Or a server that is only busy is taken for dead, and the others get its work too | Who finds out that it died, and how soon? | The provider does it, and that is said | Sommerville p.319; Software Architectures p.267; HI Networking Essentials; Decision p.126, 173 |
| X3 | One watcher alone decides that the main database is dead | Critical | The old one was only cut off, and now two of them write | The old one comes back. Who listens to it? | A majority decides | DDIA p.229-230, 396, 461 |
| X4 | All copies share one place, one power line or one real machine, although the need speaks of its loss | Mistake | One fire or one broken part takes them all | The building has no power. And then? | Not asked for | Sommerville p.318, 427; AM Single Point of Failure, Availability |
| X5 | A long night job starts from the beginning after a stop | Warning | One crash costs hours | It dies at 90 percent. Where does it go on? | It takes minutes | SE at Google p.553 |
| X6 | Nothing is said about how a new version or setting goes live | Mistake | One bad line reaches every copy in the same minute | The new version is broken. How many people notice it before you do? | A break at night is fine, or a small part gets it first and there is a way back, for the data too | Software Architectures p.250, 269; AM Single Point of Failure; Continuous Delivery p.294, 365-367 |
| X7* | Numbers are gathered, but nobody is told | Mistake | Users notice first | Who is told at three in the night? | Only pictures were asked for | Course 17 p.23; Software Architectures p.267 |
| X8 | The alarm only looks at values, and nothing notices silence | Critical | A dead server looks calm | The server is unplugged. What does "above 90 percent" say? | No news has an alarm of its own | Own thought, beside HI Metrics Monitoring |
| X9 | What watches or repairs runs on the machines or the network that it is there for | Mistake | All stop together, nobody is told, and nobody gets in to repair | All of it is down. Who tells you, and how do you get in? | Something small looks from outside | HI Metrics Monitoring; AM Single Point of Failure |
| X10 | The numbers carry a label with endless values, such as the customer | Mistake | The watching itself runs out of memory | One team adds the customer's number. How many lines are there now? | Few values, and a limit at the door | HI Metrics Monitoring, Time Series Databases |
| X11 | One fault sends a message for each machine and each minute | Warning | The real one is lost among hundreds | One fault, 80 machines, one hour. How often does the phone ring? | Put together, and sent when something changes | HI Metrics Monitoring |
| X12 | One server stops, and the others can't carry the busiest hour without it | Critical | The next one falls under the extra load, and then the last | One of three dies at noon. How busy are the other two? | A sum shows that there is room | AM Availability, Single Point of Failure |
| X13 | The spare, the switch to it, or the way back from a backup has never been tried | Mistake | On the bad day it is behind, or the steps no longer fit | When was it last switched to, or put back? | It is practised from time to time | AM Single Point of Failure; the backup: own thought, beside AM Reliability |
| X14 | There are two regions, and nothing says what each action does when they can't reach each other | Mistake | A locked account still works on the other side, or all stops though looking could go on | The line between them is cut. Which buttons still work, and where? | One region does all the work, and the other only waits | AM CAP Theorem |
| X15 | A certificate, a key or a domain name runs out on a date, and nobody watches it | Mistake | Every machine is healthy, and nobody can connect | What stops here only because of the calendar? | It renews itself, and an alarm tells when that fails | Own thought, beside AM Single Point of Failure |
| X16 | Parts find each other by the fixed address of one machine | Mistake | It is replaced, and the others go on calling the old one | Tonight the machine gets a new address. Who hears of it? | The address moves to the new machine | AM IP Addresses |
| X17 | A failure is sent as a success, with the error inside | Mistake | The alarms stay quiet | Every third answer says "database down" inside. What does the curve of failures show? | Callers and alarms look inside | API course; the alarms: own thought |
| X18 | A new version renames or drops a column while the old program still runs, or may have to come back | Critical | Saving fails during the change, and the way back fails too | Yesterday's program meets today's table. What does it find? | The change only adds, and both versions can work with it. Or a pause is allowed, and the way back keeps the new orders | Continuous Delivery p.298, 365-368; In Practice p.98 |
| X19 | A long task that was interrupted is built again from its diary, and asks the clock, chance or another company anew | Critical | It takes another way: a second charge, or a wait that begins again | It wakes up on day six of a wait of seven days. How long does it wait now? | Such answers are written in the diary and read from there | Thinking p.264-270 |
| X20 | Only the machines are watched, and not what people do with them | Mistake | All lights are green, and nobody can buy | There was no order for an hour, and every server is well. Who is told? | So long without a result is normal here | Decision p.173 |
| X21 | The parts only start in one fixed order | Warning | After a full stop, coming back takes hours, or never ends | The power is back, and all start at once. What happens? | Each one waits and tries again by itself | Decision p.126, 172 |

### One service or several (S)

Choices 18, 26, 35 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| S1* | One service reads or writes the tables of another, or lives on messages that were only meant for its inside | Mistake | A change there breaks it, and rules are passed by | The owner renames a column. Who finds out? | Said to be shared on purpose | Newman p.103-107; Cloud native p.121-122; Learning DDD p.168 |
| S2 | Steps for money or stock run through several services, and nothing takes them back | Critical | Paid, and nothing ordered | Step three fails. What did step one leave behind? | Nothing is harmed | Hard Parts p.418, 432; Cloud native p.106-110 |
| S3 | It is taken for granted that taking back works | Warning | A failed undo goes unnoticed | And if the undo fails? |  | Hard Parts p.434, 572 |
| S4 | Nobody can say how far an order is | Warning | Support cannot help | A customer calls. Where do you look? | Two steps | Hard Parts p.491-495 |
| S5 | What cannot be taken back comes before what can fail | Warning | A mail about an order that never came | Which steps cannot be undone, and where do they stand? | An apology is fine | Newman p.290-293 |
| S6 | Many services for a new product and a small team | Suggestion | Much to run, and the borders are guessed | Which need forces this? | A need that was named | Newman p.67-69, 139-140 |
| S7* | Two services that need each other for nearly every call | Suggestion | The cost of two, and the freedom of none | Can one of them work alone? | Very different load | Hard Parts p.325, 338 |
| S8* | Services cut by layer: one for screens, one for rules, one for data | Suggestion | Every small wish changes all of them | You add one field. How many boxes change? | Layers inside one service | Newman p.116-119 |
| S9* | Several services share one database, and are said to fail or grow alone | Mistake | Trouble in the database reaches all | The database restarts. Which services still work? | That is not needed | Hard Parts p.223-228 |
| S10 | A field of an answer is renamed or removed, or one value becomes a list, while old apps are still in use | Mistake | People who have not updated see errors | A phone still has last year's app. What does it get? | All callers change on the same day | HI API Design; Web API p.300-301 |
| S11 | A rule, such as a discount, is only worked out in the screen of the app | Mistake | The second app charges something else | Next month there is also a machine in the shop. What do you have to copy? | It only changes how something looks | Fowler p.47 |
| S12 | One part serves two departments that mean different things by the same word | Warning | Each change for one hurts the other | What is a "member" at the front desk, and what is it in the accounts? | Both mean the same, with the same rules | Learning DDD p.63-66 |

### Files (F)

Choice 6 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| F1* | Large files lie in the database | Mistake | It becomes slow, dear and hard to back up | What does the database do for these bytes? | Very small files | Course 15 p.21 |
| F2* | Large files pass through the own servers | Mistake | They are busy with carrying, and the way in may refuse large ones | Who has to touch each byte? | They are small, or the server must look inside | Course 11 p.22, 12 p.21; HI Handling Large Blobs; HI YouTube (video) |
| F3 | Anybody can write to the file storage | Critical | Strangers fill or change it | How does the storage know who this is? | A public drop box | Course 11 p.22 |
| F4 | A file counts as ready before the storage has confirmed it | Critical | Others open a broken file | Who says that the last byte has arrived? | It is shown as "on its way" | Course 12 p.17 |
| F5 | A very large upload begins again after a break | Mistake | It never gets done on a weak line | It stops at 90 percent. And then? | Small files | Course 12 p.6; HI Dropbox, YouTube |
| F6* | Videos or pictures come from one place for the whole world | Mistake | They stop and stutter far away | How far does each byte travel? | One region | Course Growth p.12-15, 15 p.18 |
| F7 | A permission to upload has no limit for size, kind and place | Mistake | Huge or wrong files on your bill | You meant a small photo. What else gets in? | Only own programs use it | HI Handling Large Blobs |
| F8 | A direct upload hangs on one "done" message, and nothing compares the list with the storage | Mistake | Files stay "uploading", or nobody knows them | The message never comes. Who finds the file? | Losing one does no harm, because it is simply sent again | HI Handling Large Blobs, Dropbox |
| F9 | Files of strangers are shown to others without a look | Mistake | A harmful file spreads | The link is shared a second later. Who has looked? | Only the owner sees it | HI Handling Large Blobs |
| F10 | Links to private files are open to everybody, or for very long | Critical | Whoever finds one reads the file | It lands in a forum. How long does it open? | The files are public | HI Dropbox, Handling Large Blobs |
| F11 | Uploads that stopped halfway are never cleared away | Suggestion | They are paid for each month | Many give up halfway. What stays? | A rule clears them | HI Handling Large Blobs |
| F12 | There is only one quality of a video | Mistake | It stops on a weak line | What does Ines get on the train? | All have a fast line | HI YouTube (video) |
| F13 | The pieces for watching are cut by size, like those for the upload | Mistake | A piece can't be played without the one before it | Somebody jumps to the middle. Can piece 7 start alone? | Nobody jumps or changes the quality | HI YouTube (video) |
| F14 | Files are kept on own disks, and nothing compares them with a fingerprint | Mistake | A damaged copy is given out, and copied on | One byte flips. Who notices? | The storage does it by itself | Own thought, beside GfG |
| F15 | A file is deleted by its age while something still points to it | Mistake | The picture is broken | Lou taps the photo on day 31. What happens? | Both end together | Senior course |

### Places (P)

Choice 8 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| P1 | Places are found by two plain columns for latitude and longitude | Warning | It gets slower with every place | How many rows are left after the latitude alone? | Few places | Course 13 p.9 |
| P2 | Only the square in which the user stands is searched | Mistake | The shop across the street is missing | What if I stand at the edge? | Rough results are fine | Course 13 p.16-18; HI Proximity Search, Yelp |
| P3 | Moving things keep their last place for ever | Mistake | People who left are still shown | How do you notice that an app was closed? | "Last seen" is wanted | Course 14 p.9 |
| P4 | A time of arrival is promised from the straight line on the map | Mistake | A shop across the river is offered, and the delivery is late | Two shops look equally near. Can both reach me in time? | Only a distance is promised | HI Local Delivery |

### Limits (R)

Choices 15, 21, 27 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| R1 | A limit is read, compared and then written | Mistake | Requests at the same moment slip through | Two arrive together. What does each of them read? | A rough limit is fine, or the store does all three in one step | Course 1 p.18; HI Rate Limiter (video) |
| R2 | Each server counts for itself | Mistake | Everybody gets the limit once for each server | How does the second server learn what the first one saw? | Each server only guards itself, or callers are spread evenly and a rough limit is enough. Or it is only for the time in which the counter is away | Course 1 p.19; HI Rate Limiter |
| R3 | Nobody has decided what happens when the counter is down | Mistake | Either everybody is shut out, or a flood gets through | The counter is gone. Who gets in, and what does that cost? | It is decided, with a reason and an alarm. That each server counts for itself meanwhile is an answer too | Course 1 p.3; HI Rate Limiter; HI Rate Limiter (video) |
| R4 | Many workers call an outside service, and nothing counts them together | Mistake | It is flooded, and shuts you out | Thirty workers, and 800 calls a second are allowed. Who counts? | Far below the limit | HI Notification System, Web Crawler |
| R5 | Each user or each server fetches the same outside data for itself | Mistake | The allowance of the other company is used up | 5,000 people watch one price. How many calls leave your house? | Such calls are free and without a limit | HI Robinhood |
| R6 | A counter gets the time at which it ends in a second step, or a new one with each request | Mistake | Somebody who calls all day stays shut out | A program calls every few seconds. When does it start at zero again? | Each piece of time has its own counter | HI Redis |
| R7 | People who are not signed in are limited by their network address | Warning | A whole school shares one allowance | 300 pupils sit behind one address. Who is refused? | Everybody signs in | HI Rate Limiter; AM IP Addresses |
| R8 | A waiting room stands before the page, and the booking doesn't ask who was let in | Mistake | Programs go around it and take everything | I call the booking directly. Am I refused? | Nothing is scarce | HI Flash Sale |
| R9 | A sale opens at a known minute, and all arrive at the booking database | Warning | Requests pile up, and those refused press again | A million press at noon, and it can do ten thousand a second. Where are the others? | No more people come than a test showed it can take | HI Flash Sale, Ticketmaster |
| R10 | A limit or a block goes by the network address, and a balancer stands in front | Mistake | All users look like the balancer, or somebody writes a false address into the request | Whose address does your server see, and who wrote it? | The own way in writes it anew, or the limit is for each account | AM IP Addresses |
| R11 | A limit counts in fixed pieces of the clock | Warning | Twice as many get through around the full minute | 100 a minute are allowed. How many can come between 11:59:59 and 12:00:01? | A rough limit is enough | Own thought, beside AM Handbook, rate limiting programs |
| R12 | Links are followed without a limit for depth or for one site | Mistake | A site that invents pages keeps the crawler for ever | Page 900,000 of one site is empty. What stops you? | Only a fixed list of pages is read, and no links are followed | HI Web Crawler (video) |
| R13 | A refusal doesn't say when to come back | Suggestion | Programs try again at once | You are refused. What should your program do now? | Only your own programs call, and they wait longer each time | HI Rate Limiter (video) |
| R14 | The limit depends on something that its place can't see, such as a paid plan | Mistake | People who paid are cut off | The gateway counts to 100. How does it know that Ada paid for 1,000? | It stands in a signed pass, or the gateway can look it up quickly | HI Rate Limiter (video) |
| R15 | The caller decides how deep an answer goes | Warning | One request costs as much as thousands | What is the most that one request can make the database fetch? | Only fixed questions are allowed, or depth, length and cost have an upper limit | API course |
| R16 | Wrong passwords are only counted for each network address, or not at all | Mistake | Somebody tries out one account from many machines. If her account is simply locked, any stranger can lock her out | 1,000 machines each try Ana's account once. Who notices? | Nothing can be guessed here: no passwords, no codes | Own thought, beside In Practice p.194-195 |

### Names and links (N)

Choice 12 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| N1 | A name is cut from a fingerprint, and two can be the same | Critical | A link opens somebody else's page | Two addresses get the same code. And then? | The name comes from a number that is unique | Course 5 p.7-8 |
| N2 | The browser may remember a redirect for good, but clicks are counted or links can change | Mistake | Later clicks are never seen, and a changed link still leads to the old place | What does the browser do the next time? | Nothing is counted, and links never change | Course 5 p.4; HI Bitly |
| N3 | Codes follow a rising number, and what they open is not for everybody | Mistake | A stranger walks through other people's links | You got the code 8Qf1. Which one do you try next? | All of it is public | HI Bitly |
| N4 | Something that can be wrong when it says "seen" decides what is skipped | Mistake | New things are never looked at, and nobody knows | It says "seen" about something new. What happens? | The main store is asked once more, or some loss is fine | HI Web Crawler, Tinder (video) |

### Who may do what (Y)

Choices 31, 33 of the topic list.

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| Y1* | Someone outside reaches the database or an inner part directly | Critical | They get around all rules | What stops a stranger who asks this directly? | The provider checks each user there | Software Architectures p.242, 257, 277 |
| Y2 | Nobody checks whether this user may see or change this very thing | Critical | Users see each other's data | I change the number in the address. What do I get? | All of it is public | Software Architectures p.276-277; HI API Design |
| Y3 | Personal data travels or lies there in plain form | Mistake | It can be read on the way or from a stolen disk | Somebody copies this disk. What can they read? | Public data | Software Architectures p.277; Sommerville p.414, 432 |
| Y4 | What comes from outside is used without a check | Warning | Broken data, and values that make no sense | Where is a nonsense value stopped? |  | Software Architectures p.277; Sommerville p.327 |
| Y5 | Important changes leave no trace | Mistake | Nobody can clear up a dispute | Who changed this balance on Tuesday? | Nothing important | Software Architectures p.278; Sommerville p.417 |
| Y6 | Personal data lies in messages, rows or files that are kept for ever | Mistake | Nobody can delete it when the person asks, or it is kept longer than promised | How do you forget one person? | All data of one person can be found and deleted, or each person has a key that can be destroyed | Serverless p.253-256; HI WhatsApp (video) |
| Y7 | The server takes "who I am" from the request itself, or from a header that anybody can write | Critical | Anybody orders or cancels in the name of others | I put your number where mine was. What happens? | The own way in removes what the caller wrote and passes on a checked name, and nothing reaches the server by another way | HI API Design, Live Comments; the header: own thought, beside AM API Gateway |
| Y8 | Programs of strangers run without walls and without limits | Critical | One of them stops the service, or reads what belongs to others | It never ends, and it calls out. What stops it? | Only your own programs run | HI LeetCode |
| Y9 | A signed pass is good until it ends, and nothing can cancel it | Critical | Somebody who was blocked, or a thief, stays in | Omar is blocked at noon. What does his next click do? | It ends after a few minutes and renewing it asks again, or a list of cancelled ones is asked | Own thought, beside GfG |
| Y10 | Passwords, passes or private texts are written into the logs | Critical | Whoever reads the logs can act as the user, or read what is private | Who can read them, and what could they do with it? | They are taken out before anything is written | Own thought, beside HI Twitter (video) |
| Y11 | The cookie alone proves who wants a change | Critical | A stranger's page sends money away in Lea's name | Another site sends this from her browser. What goes along by itself? | The form carries a second secret. Or the cookie stays at home when another site asks, and no mere link changes anything | API course; the repair: own thought |
| Y12 | What one person typed is shown to others just as it came | Critical | It can hold a program, and that acts as the reader | Ben's comment is a program. What does Ada's browser do with it? | It is always shown as plain text | API course |
| Y13 | A question to the database is glued together from what people type | Critical | A search box can read or delete everything | Somebody types a command in place of a name. Who obeys it? | The values travel apart from the question | API course |
| Y14 | "Sign in with another company" takes a pass that only opens data | Critical | A pass made for another app opens Sam's account | This pass opens a calendar. Does it say who holds the phone, and for which app it was made? | A pass about the person, made for this app, is checked | API course; the account: own thought |
| Y15 | The server says to every website that asks: you may read this, also with the user's cookie | Critical | Another site reads Lea's orders | Which sites may read this in her browser? | All of it is public | API course |
| Y16 | An action is meant for owners, and the server only asks whether somebody is signed in | Critical | Any guest can delete a hotel | A guest sends the owner's "delete". What says no? | Everybody may do everything | Senior course |
| Y17 | The server is said to be blind for the messages, but it searches them or shows their first line | Critical | Either the promise is false, or the function can't work | Which box has to read the words for this? | It is done on the phone itself | Senior course |
| Y18 | One password of one service opens all data | Mistake | One leak, and everything is out | The password of the mail worker stands on the internet. What can be read with it? | It is one small program with one kind of data | In Practice p.194-197; Decision p.116 |

### Systems with a model in them (later group) (A)

| | When | Level | What happens | BOB asks | Not if | From |
|---|---|---|---|---|---|---|
| A1 | A new model replaces the old one without a test | Critical | A worse model reaches everybody | Who stops a worse model? | A trial without real users | ML 8 p.27; GenAI 7 p.27, 9 p.21 |
| A2 | The large model looks at every item for each request | Mistake | Far too slow | How many items does it look at for one page? | Few items | ML 6 p.27 |
| A3 | The closest match is found by comparing with millions, one by one | Warning | It slows down with each new item | How many comparisons does one question need? | Few items, or it must be exact | ML 2 p.22-23; GenAI 6 p.19-20 |
| A4* | New things have no way into the search index | Mistake | They cannot be found | Somebody adds one now. When does it show up? | The set never changes | ML 2 p.20, 9 p.16; GenAI 6 p.31 |
| A5 | There is a new model, but the stored number rows (vectors) are from the old one | Critical | They cannot be compared | Which model made the stored ones? | That side did not change | ML 9 p.16 |
| A6 | The question and the documents go through different models | Mistake | The matches mean nothing | Do both live in the same space? | Search by words only | GenAI 6 p.16 |
| A7* | What users do never comes back as training data | Mistake | The model never gets better | Where do tomorrow's examples come from? | A fixed set, and that is said | ML 3 p.18, 8 p.26 |
| A8 | Answers are worked out in advance although questions are free text | Mistake | Most questions have no answer | Can you list all questions beforehand? | A few that are asked often | ML 1 p.27 |
| A9 | Nothing is planned for a new user or a new item | Warning | An empty or random list | What does a first visitor see? | There are none | ML 6 p.32, 9 p.16 |
| A10 | Only clicks are rewarded | Warning | Loud titles win, and people leave | And if the title lies? | The click is really the goal | ML 6 p.3 |
| A11 | Nobody watches whether the answers are still right | Warning | Quality fades while every light is green | All servers are green. Is it still right? |  | ML 1 p.30 |
| A12 | Harmful things are found, but nothing happens, or no person sees the unclear ones | Mistake | They stay online, or the wrong ones go | The score is 0.99. What now? And at 0.5? | It only gives advice | ML 5 p.21 |
| A13* | Company knowledge or news is needed, and the model gets nothing to read | Mistake | It makes things up | Where does the model read last week's page? | A few facts that fit into the prompt | GenAI 6 p.4-8 |
| A14 | Whole documents are one entry in the index | Mistake | Details drown, and the prompt gets too long | Which paragraph does a book of 300 pages match? | Very short documents | GenAI 6 p.10 |
| A15 | Sources are asked for, but the pieces do not know where they come from, or nobody compares the sentence with its piece | Mistake | Nobody can check the answer | Where did this sentence come from? | Not asked for | GenAI 6 p.3, 5; LLM Era p.280, 286, 290 |
| A16* | What users write is not checked, or what the model answers is shown or carried out unchecked | Critical | Harmful answers get through, or the model's words delete a table | The question was harmless. Is the answer? | No free text, and a checked set of answers | GenAI 4 p.41-42, 9 p.23-24; LLM Era p.91 |
| A17 | Minutes of work hang on one open request | Mistake | It breaks off, and the cost is lost | The user closes the page in minute three. And then? | A few seconds | GenAI 10 p.3, 11 p.2 (the queue is our own addition) |
| A18 | The whole conversation, or all that was ever noted, is sent each time | Warning | It gets too long and dear | What goes in at turn 200? | Conversations are short | GenAI 4 p.2, 42; the notes: own thought, beside AM AI Agent |
| A19 | Private text goes into the training as it is | Mistake | The model can repeat it to others | Can a mail of one person turn up at another's? | Public, or allowed | GenAI 2 p.6, 4 p.4 |
| A20 | A search by meaning takes the nearest few, and filters after that | Mistake | "Only what is in stock" finds nothing, although there is some | 1 of 500 is in stock. How many of your nearest 20 are left? | The filter keeps nearly all | HI Vector Databases |
| A21 | An answer starts again on another machine and is added to the old half | Mistake | Two beginnings stand one after the other | The machine dies at word 200. What stands there next? | The new one takes the place of the old | Own thought, beside HI ChatGPT |
| A22 | Work goes on after the person pressed stop | Warning | Costly machines make what nobody reads | Stopped after 3 of 30 seconds. What runs at second 20? | The work is cheap | HI ChatGPT |
| A23 | A model can delete, send or buy, and only a sentence in its instructions says that it has to ask first | Critical | One day it does it without asking | The model ignores that sentence. What else stops it? | It can change, send and buy nothing | Own thought, beside AM AI Agent |
| A24 | An assistant has one memory or one browser for all people | Critical | Ben reads what Ada told it | Ben asks what it knows about Ada. What does he get? | They share it on purpose | Own thought, beside AM AI Agent |
| A25 | A model may call its tools again and again, without an upper number | Mistake | The cost goes on, or nobody gets an answer | The tool fails each time. When does it stop, and what does Sara read then? | The steps are fixed | AM AI Agent |
| A26 | A document is changed or deleted, and its pieces stay in the search by meaning, or answers made from it are still stored | Mistake | The answer quotes last year's fee | Nadia deletes a page. What is answered tomorrow? | The documents never change | AM Tech Stack; deleting: own thought; LLM Era p.232, 283 |
| A27 | A stored answer is given for questions that only mean something similar | Critical | "Can I cancel?" gets the answer to "Can't I cancel?", or somebody gets the answer made for another person | Which two questions share this answer, and should they? | Only the same words count, and the answer is the same for everybody who gets it | Own thought, beside LLM Era p.80, 140 |
| A28 | The limit counts questions, and one can cost a thousand times as much as another | Mistake | Somebody stays below the limit and uses up the money of the month | What is the dearest thing that one allowed question can ask for? | All cost about the same | LLM Era p.92-94; Web API p.185 |
| A29 | Numbers and names are only looked up by meaning | Mistake | "E4012" finds texts on other errors | Somebody types the exact number. Which search finds exactly that? | People only describe what they mean | LLM Era p.215, 227, 280 |
| A30 | The next question is looked up without what was said before | Mistake | "And for children?" finds anything about children | Which words reach the search at the third question? | Each question stands alone | LLM Era p.262 |

## Failures to press

The strongest questions in the list are about something that stops. In a lesson they can be buttons on the drawing: the user presses one, BOB crosses out the part, and the user says what still works before BOB tells. (Call) These 48 fit most lessons, and [the topic list](2026-12-27-lessons-topics.md) says which go with which.

**Machines**

- **Stop this server.** Who notices, and who takes over?
- **Empty the cache.** Can the database bear it?
- **Fill the memory.** What is thrown out first, and was it needed?
- **Let the spare take over.** What did it never hear of?
- **Add one machine.** What moves, and who waits meanwhile?
- **Stop the watcher.** Who tells you that something is wrong?
- **Switch off a whole building.** What stood only there?
- **Cut the line between two regions.** Which buttons still work, and where?
- **Publish a broken version.** How many copies get it, and what is the way back?
- **Let the certificate run out.** Who knew the date?
- **Take one server away at a quiet hour.** What was it still doing?
- **Put back every store from its own backup of last night.** What does one know that the other doesn't?
- **Start everything at once** after a full stop. Who waits for whom?
- **Put one password on the internet.** What can be read with it?

**Messages**

- **Lose the answer.** The purchase worked, but the reply never came. What does the second try do?
- **Send the message twice.** What happens the second time?
- **Deliver it a day late.** Which day does it count for?
- **Send a false "paid".** Who believes it?
- **Send yesterday's true "paid" again.** What goes out a second time?
- **Lose the message "upload finished".** Who finds the file?
- **Put something in front that can never be done.** What happens to all behind it?
- **Stop what feeds the index.** What can't be found, and since when?

**Time**

- **Freeze the worker.** It wakes up after its hold ran out. What stops it?
- **Pay too late.** The money comes when the seat belongs to somebody else. What now?
- **Stop the job on the clock.** Which holds, reminders and lists stand still?
- **Make the mail company slow, not dead.** It answers after 30 seconds. Which workers are stuck?
- **Bring the dead part back** while 600 callers wait for it. How long does it live?
- **Lose the answer just before closing time.** What does the second try hear?
- **Restart the counter halfway.** What is counted twice, and what never?
- **Publish a new version** while some orders are halfway through. Which steps do they follow?
- **Go back to yesterday's version** after a day of new orders. What does it make of them?
- **Set the clock back by a minute.** Which holds end too late?
- **Send the full limit just before and just after the full minute.** How much gets through?

**People**

- **Two at once.** Both want the last one. What does each of them read?
- **Send ten times as much.** What fills up first?
- **Make one thing famous.** First everybody reads it, then everybody writes to it. What helps against which?
- **Cut the phone's line for ten seconds.** What is missing afterwards?
- **Open a second device.** What does it get?
- **Block somebody.** Where are they still shown, and what can they still do?
- **Repair 4,000 old orders.** Who gets a mail tonight?
- **Hand in a program that never ends.** What stops it?
- **Put a whole office behind one address.** Who is refused?
- **Close the app after the second of four calls.** What stays behind?
- **Open last year's app.** What does it understand of the answer?
- **Change the number in the address.** Whose order is shown?
- **Visit the page of a stranger** while signed in. What does it send in your name?
- **Raise the price** while somebody fills in the form. What is charged?
- **Delete 1,000 rows by mistake.** What do the copies hold now?

## Where the page numbers lead

Page numbers are those of the PDF file, not the printed ones.

| Short name | Source |
|---|---|
| Course | System design course, number of the chapter; "Growth" is the chapter on growing from zero to millions of users |
| ML, GenAI | The two courses on machine learning and on generative AI, number of the chapter |
| DDIA | Designing Data-Intensive Applications, 2nd edition |
| Hard Parts | Software Architecture: The Hard Parts |
| Newman | Building Microservices, 2nd edition |
| Events | Building Event-Driven Microservices |
| Serverless | Software Architecture Patterns for Serverless Systems |
| Cloud native | Design Patterns for Cloud Native Applications |
| Burns | Designing Distributed Systems |
| Software Architectures | Designing Software Architectures: A Practical Approach |
| Sommerville | Software Engineering |
| SE at Google | Software Engineering at Google |
| Architecture intro | Introduction to Software Architecture and Design Thinking |
| HI | The lesson of that name in your Hello Interview folder. The lessons have no pages. With "(video)": the walkthrough of that name in Hello Interview's playlist on YouTube, by the words spoken in it |
| AM | The lesson, newsletter or handbook of that name in your AlgoMaster folder. "AI Agent", "Tech Stack", "Load Balancers", "Real-Time Communication" and "API Gateway" are newsletters |
| Click | The video "Give Me 44 Minutes, I'll Make System Design Click Forever" by Zachary Huang, by the words spoken in it |
| GfG | The page with 100 interview questions on GeeksforGeeks |
| API course | The video "System Design Course" on the channel freeCodeCamp, by Hayk Simonyan, by the words spoken in it |
| Senior course | The video "Design Systems Like a Senior Engineer" by Hayk Simonyan, by the words spoken in it |
| Continuous Delivery | Continuous Delivery |
| In Practice | Software Architecture in Practice, 4th edition |
| Decision | Software Architecture and Decision-Making |
| Effective | Effective Software Architecture |
| Learning DDD | Learning Domain-Driven Design |
| Fowler | Patterns of Enterprise Application Architecture |
| Thinking | Thinking in Distributed Systems |
| Coulouris | Distributed Systems: Concepts and Design |
| Cachin | Introduction to Reliable and Secure Distributed Programming |
| Kafka Streams | Mastering Kafka Streams and ksqlDB |
| Web API | Principles of Web API Design |
| LLM Era | System Design for the LLM Era |
| Own thought | BOB's own check, with the source that led to it. Its facts are looked up once more when a lesson uses it |
| Own cases | Your 25 worked cases (number) and your exercise notebook (E and number) |

**What was read.** In full: all chapters of the three courses, your own cases and exercises, "Designing Distributed Systems" and "Introduction to Software Architecture". In part: DDIA (chapters 1 to 13), and the chapters of the other books that fit system design. From the Hello Interview folder: all 69 lessons as text, and the 24 videos by the words spoken in them. From the AlgoMaster folder: 14 lessons with the words of their 11 videos, 14 newsletters (three are only previews), the handbook, the small programs, and the 33 small designs. Its programming exercises, its guides to Git and to interviews about behaviour, and six newsletters without system design were left out. From the list of links: eleven videos by the words spoken in them, nine of them walkthroughs by Hello Interview, and two pages on GeeksforGeeks. One of these is only a table of contents, and its links were not followed. The page on InterviewBit refuses to be read by a program. Four more videos by the words spoken in them; two of them gave no check. Of the 19 books that came last, two had been read before. Of the other 17, "Thinking in Distributed Systems", "System Design for the LLM Era" and a small book of recipes for microservices were read whole, and of 13 only the chapters that fill a gap. "Technology Strategy Patterns" was left out, because it is about plans for management. The drawings in the books, the lessons and the videos could not be read.

**How it was checked.** 50 checks, most of the critical ones among them, were compared with their pages by a second reader. None was wrong, and wrong page numbers were corrected. For the other checks, only the pages in books other than DDIA were tested, by the words on them. The course and DDIA pages of those checks come from the first reading. The 76 checks that came from the Hello Interview folder were all compared with their lessons by two more readers: 58 were fine, and 11 got a better wording, level or source. For seven, the lesson only led to the thought and doesn't say it. These have "Own thought" in the last column. The 17 checks from the AlgoMaster folder and the 14 older ones that it changed went the same way: 13 were fine, and 18 got a better wording, level or source. Of the 17, six are BOB's own thought, in whole or in part. The 21 checks from the list of links, and the 13 older ones that they changed, were read by a second reader against the notes on the videos and by own knowledge, and not against the videos themselves: 12 were fine, and 22 got a better wording, level or source. Of the 21, six are BOB's own thought, in whole or in part. The limits of products in them were looked up on the makers' pages. The 25 checks from the last books, the 16 from the last videos, and the 14 older ones that they changed were read by a second reader. Those that name one of the last books were compared with the pages, the others were judged by own knowledge: 25 were fine, and 30 got a better wording or source. Of the 41, nine are BOB's own thought, in whole or in part. Rules of browsers and limits of products were looked up at their makers.
