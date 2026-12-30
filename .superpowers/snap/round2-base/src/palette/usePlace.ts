// The palette's place, remembered on the device.
import { useState } from "react";
import { readPlace, writePlace, type Place } from "./dock.ts";

const STORE = "bob.palette.place";

function remembered(): Place {
  try {
    return readPlace(localStorage.getItem(STORE));
  } catch {
    return readPlace(null);
  }
}

export function usePlace(): [Place, (next: Place) => void] {
  const [place, setPlace] = useState(remembered);
  const keep = (next: Place) => {
    setPlace(next);
    try {
      localStorage.setItem(STORE, writePlace(next));
    } catch {
      // It stays there for as long as the board is open.
    }
  };
  return [place, keep];
}
