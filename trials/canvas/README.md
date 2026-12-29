# Canvas trial

Can Excalidraw 0.18.1 carry BOB's canvas? This page has groups that move with what is inside them, pieces that stay
whole, arrows that stay attached, findings that sit on their pieces, and a meter for the frames of a drag. It uses no AI
and saves nothing: closing or reloading the page starts over.

Run every command in this folder, `trials/canvas`. The first time, run `npm install`.

## On the Mac

    npm run mac

This opens the "BOB Trial" window. The first start compiles the window's Rust part, which takes a while. Close the window
to stop.

The window loads the page from the development server, and there Tauri does not apply the content policy in
`src-tauri/tauri.conf.json`. So a page that works in this window says nothing about the policy.

## On the iPad

    npm run ipad

1. The Mac and the iPad must be on the same Wi-Fi network.
2. The command prints a line that starts with "Network:". Open that address in Safari on the iPad. It looks like
   `http://192.168.1.20:4173`, with your Mac's own number. `ipconfig getifaddr en0` shows the number too.
3. If macOS asks whether `node` may accept incoming connections, the iPad can only connect if you allow it.
4. Press Ctrl+C in the terminal when you are done.

The page is open to your home network only while `npm run ipad` runs. Anyone on the network can open it then, and all
they get is this page.

Turn off Low Power Mode on the iPad before point 7. It can lower the frame rate and spoil the reading.

## Checklist

Do these on the Mac and on the iPad. The page shows the same list with boxes to tick. Point 2 undoes point 1, so keep
the order.

1. Drag Region: everything inside moves with it.
2. Undo once: everything is back.
3. Drag one service: only it moves, and its arrows follow.
4. Draw an arrow from Link cache to the icon of Links (drag, do not tap), then drag Links: the arrow follows.
5. Drag a piece from the palette into Data, then drag Data: the new piece goes along.
6. Zoom and scroll: badges and an open window stay on their pieces.
7. Fill to 80 pieces, drag Region: smooth, and the meter's 95th percentile is at most 35 ms.

Good to know:

- Undo is Cmd+Z, or the arrow at the bottom of the canvas: on the left, or on the right on an iPad held upright.
- Start the arrow of point 4 on a piece. Started on empty space inside a group, it is attached to that group. Between two
  pieces that already have an arrow, the new one lies exactly on the old one.
- Once the Apple Pencil has touched the canvas, a finger no longer draws arrows, only the Pencil does. The pen button at
  the left end of the toolbar, or at the right edge on an iPad held upright, lets the finger draw again.
- Hover over a badge to open its window. Click or tap it to keep the window open.
- The x in a window removes that finding until you press Reset. The four other buttons do nothing in this trial.
- The meter times a drag of a quarter of a second or more. It counts the frames in which the pointer moved and the one
  after each. A steady 30 frames a second is 33.3 ms, and the limit of 35 ms leaves room for rounding.
- A group takes along the pieces and groups inside it, and the arrows with both ends inside. Loose shapes and text drawn
  by hand stay where they are.

## Tests

    npm test
    npm run build
