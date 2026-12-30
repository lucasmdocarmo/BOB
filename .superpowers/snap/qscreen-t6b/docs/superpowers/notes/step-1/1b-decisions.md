# Decisions made while building part 1b

Written 2026-12-23. The plan left these open, or something seen while building spoke against it. Each was decided without asking. "If wrong" says what changing it costs. The order within each part is that of the building.

## What you can notice

**Selecting and deleting**

1. "Delete" asks only when one group is selected together with something in it. Two groups, or a group and a loose piece, or everything (Cmd+A), go without a question, and one undo brings them back. If wrong: a question in the plural.
2. A cancelled Cmd+X leaves its copy on the clipboard. Cmd+X with nothing selected does nothing. If wrong: a condition each.
3. "Select all" from the right-click menu, on a board with one group around everything, takes only the piece that was pressed. Cmd+A takes all. If wrong: one more place to change.
4. A press on a new spot ends a drag whose release was lost. Ending it by "no button is pressed" was tried and taken back, because the Mac's window can report that in the middle of a drag. If wrong: an outline follows the pointer until the next press.

**Names, notes and texts**

5. Escape drops a name that is being typed, but keeps a note. If wrong: one line.
6. Cmd+Z in a name field that was not touched closes the field and undoes on the board. If wrong: one condition.
7. A group's name follows its type until you name it yourself. If wrong: one condition.
8. A double click on the words of an arrow opens them, also where the arrow was bent by hand. If wrong: one condition.
9. Names are 14 px and not 13, because your main screen shows them at 1x. 21 of the 379 names stand out by up to 7 px a side. If wrong: one number, or a narrower wrap for those.
10. Words written on arrows and free texts use the font of the pieces at 16 px, not the hand-drawn one. If wrong: two values.
11. A text started within 30 px of the middle of a piece or a group is centred there by Excalidraw. If wrong: parts are locked while the text tool is chosen, which brings faults of its own.
12. A text written inside a group stays a text of yours. Excalidraw made it a part of the frame, which could never be edited again. If wrong: one rule fewer.

**Arrows**

13. A new end, or one dragged with a right-angle arrow, comes to 5 px from the side it is at. Dropped on the middle of a piece it goes to the side that faces the other end. At a group it stays at its side. If wrong: one call less.
14. A free end counts as attached within 10 px of an edge, or anywhere inside a filled shape, as in Excalidraw. So a copy can catch a free end near it (up to 32 px if the copy still lists the arrow). If wrong: one condition.
15. An arrow drawn from inside a group to that group's own title is attached to the group, and its end stays on the title until the next move. If wrong: that end looks odd until then.
16. An end that is attached again after an undo aims at the shape's middle, so a straight arrow can shift a little. If wrong: the old aim is remembered.
17. An arrow attached to a second icon lets go when that icon is erased. Rare, and you see it.
18. One click with the arrow tool and nothing more is dropped. A longer line that was left unfinished is kept. If wrong: a loose line to delete.
19. Free arrows that you group by hand with shapes go with those shapes.
20. Arrows follow the side of a group whose size you change. If wrong: one condition.

**Groups**

21. A larger group always lies under a smaller one, also after "Bring forward". If wrong: another order, which some boards need two corrections for.

**Colours**

22. Messaging and edge tiles got a new colour, so that no two kinds pass for each other. Messaging and processing still look alike with red-green colour blindness, but every icon has its own drawing and a name. If wrong: two values.
23. BOB's menu offers no colour for the board, only dark and light. If wrong: a few lines.
24. The name on a group's tag takes white or dark ink, by what lies behind it. If wrong: one function.
25. Words in a shape change their ink when it is one of BOB's two and cannot be read there, also black that you picked by hand. If wrong: one condition.
26. What you paste takes the ink that can be read on its new board, in the same way. If wrong: one function.

**Keys and the palette**

27. BOB also stops Cmd+Shift+H, Cmd+I and "?", because Excalidraw does with them what the plan stops under other keys. If wrong: three keys come back.
28. Shortcuts are Cmd only, not Ctrl. If wrong: matters only for a Windows or Linux version.
29. Enter presses the button or menu row that has the keyboard's focus. Delete still deletes what is selected. Excalidraw's own tools cannot be chosen by Enter; its number and letter keys can. If wrong: one condition.
30. Each press of an arrow key is an undo step of its own. Excalidraw cannot undo such a move at all. If wrong: many small steps.
31. A finger can scroll the palette, and drags a piece out sideways. To be seen on the iPad in 1c. If wrong: one value.
32. The palette hides while Excalidraw's main menu is open, and placing a piece finishes a text that is being typed. If wrong: two lines.
33. The palette does not scroll the board at its edge while dragging. If wrong: 30 lines from Owl.

**The app**

34. The oldest macOS is 13. Part 1a said 11, where the window would have stayed empty. If wrong: one number.
35. If BOB's rules fail at every single press, the message about it keeps coming back and its X does not close it. No board is known that gets there. It waits for the next part. If wrong: a nuisance at the bottom of the board, and drawing goes on.

## Inside

36. A damaged number, name or note on a pasted piece says nothing instead of stopping the save. If wrong: one setting of a library that is there already.
37. A group name with a line break in it, from a damaged board, is cleaned when it is read. A piece without a place is left alone. Otherwise such boards would never settle. If wrong: a pasted name loses a tab, a damaged piece stays as it is.
38. `bob.ts` was cut into four files before more was added. If wrong: moved functions.
39. The styles of the palette and of the bar have files of their own, and helpers that only the bench uses live there. If wrong: moved lines.

## After the trial in the Mac's window

45. (No longer so, see 50.) Excalidraw's panel of colours stays away with the arrow tool and while only arrows are selected, because it covered the pieces beside the palette, where arrows begin. "Style" in the arrow's bar brings it. If wrong: one condition.
46. A search begins with what has exactly the typed name, and a part comes before a group: "cluster" begins with the group, "service" with the part. While the name is not complete, groups are at the end. If wrong: the order in one function.
47. Undo, Redo and Select All in the Mac's Edit menu are BOB's own items, and always enabled. The ready-made ones know only typed text and did nothing on the board. If wrong: they can be told when there is nothing to undo.

48. An arrow or a line of which nothing can be seen is not kept and never saved, because Claude will read the drawing and would take it for a call. An end of an old arrow dragged on to its own beginning stays on the board until the next undo or opening. A piece can still name such an arrow for a while, so whatever reads a board for Claude skips names of arrows that are not there. If wrong: one test of what counts as seen.

49. An arrow that is about to join two different things is always kept, also when nothing of it can be seen for a moment, because the edges of two close pieces can meet in one point. For that BOB has Excalidraw make its last waiting move just before the release. If wrong: arrows between close pieces are lost again, which the scenario `clicks` shows.

## The second round on the canvas

After the learner's first try of the app, 2026-12-23. The plan is [canvas-round-2](../../plans/2026-12-23-canvas-round-2.md).

50. The drawing panel is always at the left, as in Owl, and a button hides it. The palette starts at the right, so that both have room. "Style" in the arrow's bar is gone. If wrong: which side each starts at.
51. Lining up is BOB's own. Excalidraw's shows its buttons for one shape of several parts, where nothing can move, and would shuffle the contents of a group. BOB's shows from two things on. If wrong: one condition.
52. The frame of a piece goes round its icon and its name and is as large as they are. Before, it was always 96 by 104, with room for three lines of name. If wrong: one function, and arrows that move with it.
53. Arrows at the left and right of a piece meet the middle of its icon, not of icon and name together, so that they are straight between pieces in a row whatever the names are. On older boards they move up a little, once. If wrong: one length.
54. A piece belongs to a group by the middle of its icon, so that a longer name cannot move it out. If wrong: one line.
55. A click on an arrow button starts a line that follows the pointer, and the next press chooses what it goes to. In draw.io a click makes a copy of the thing at once, which nobody asked for here. Dragging from the button works too. If wrong: what one press does.
56. A new arrow is selected, and still the buttons show at the next thing, so that several arrows can be drawn in a row. Only a button that would cover the end or a handle of an arrow is left out. If wrong: one condition.
57. A thing lined up on to a group becomes its member, as when it is dragged there: one rule for both. If wrong: one undo.

58. The bar, the name field and the question before deleting lie over a palette that stands free, but under what Excalidraw opens: its menus and colour picker, the board's properties, the eye dropper. If wrong: four lines of style.
59. A line that waits for the second click stays when the window loses the focus; one that is dragged ends there, because the release can get lost. If wrong: one condition.
60. Where a longer name leaves less than 5 px between two pieces, their arrow goes as Excalidraw leads it, through a loop, because it would at the next drag anyway. If wrong: one line in `leading.ts`.

## How it was built

40. No git: every review read the difference of two copies of the folder. If wrong: only your sorting of files that are not committed.
41. Builders with separate files worked at the same time, some before the task they build on was reviewed, because you asked for speed. Tasks 3, 9, 11 and 12 were split for that, and joined later by one owner. If wrong: a failing join, which the whole check would show.
42. One reviewer for each task or pair, two for the riskiest (Task 8), and one for the whole at the end. If wrong: a fault is found later.
43. Small findings were mostly cured at once, not collected, where the file was open anyway or the next task stood on it. If wrong: longer rounds.
44. The real window is tried by the session that led the work, and the working files in `.superpowers/` stay, because there is no git history to look things up in.
