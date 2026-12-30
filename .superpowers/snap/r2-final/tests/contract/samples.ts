// Written by `npm run contract` from the Rust types. Do not edit.
import type { EventSamples, Samples } from "../../src/api/commands.ts";

export const samples: Samples = {
  boards: {
    "ask": [
      null
    ],
    "gives": [
      [
        {
          "attempt": null,
          "deleted_at": null,
          "elements": 2,
          "id": "b1",
          "title": "Chat",
          "updated_at": 1000,
          "version": 3
        },
        {
          "attempt": {
            "finished": false,
            "stage": 3,
            "title": "Chat system"
          },
          "deleted_at": null,
          "elements": 2,
          "id": "b1",
          "title": "Chat",
          "updated_at": 1000,
          "version": 3
        }
      ]
    ]
  },
  add_board: {
    "ask": [
      {
        "title": "Chat"
      }
    ],
    "gives": [
      {
        "attempt": null,
        "deleted_at": null,
        "elements": 2,
        "id": "b1",
        "title": "Chat",
        "updated_at": 1000,
        "version": 3
      }
    ]
  },
  rename_board: {
    "ask": [
      {
        "id": "b1",
        "title": "Chat"
      }
    ],
    "gives": [
      null
    ]
  },
  board: {
    "ask": [
      {
        "id": "b1"
      }
    ],
    "gives": [
      {
        "files": [
          {
            "data_url": "data:image/png;base64,AAAA",
            "file_id": "f1",
            "mime": "image/png"
          }
        ],
        "id": "b1",
        "scene": "{\"elements\":[]}",
        "title": "Chat",
        "version": 3
      }
    ]
  },
  save_board: {
    "ask": [
      {
        "base_version": 3,
        "id": "b1",
        "new_files": [
          {
            "data_url": "data:image/png;base64,AAAA",
            "file_id": "f1",
            "mime": "image/png"
          }
        ],
        "on_conflict": "ask",
        "scene": "{\"elements\":[]}"
      },
      {
        "base_version": 3,
        "id": "b1",
        "new_files": [
          {
            "data_url": "data:image/png;base64,AAAA",
            "file_id": "f1",
            "mime": "image/png"
          }
        ],
        "on_conflict": "keep_mine",
        "scene": "{\"elements\":[]}"
      },
      {
        "base_version": 3,
        "id": "b1",
        "new_files": [
          {
            "data_url": "data:image/png;base64,AAAA",
            "file_id": "f1",
            "mime": "image/png"
          }
        ],
        "on_conflict": "set_aside",
        "scene": "{\"elements\":[]}"
      }
    ],
    "gives": [
      {
        "kept_files": [
          "f1"
        ],
        "outcome": "saved",
        "version": 4
      },
      {
        "outcome": "changed_elsewhere",
        "version": 4
      },
      {
        "outcome": "set_aside",
        "version": 4
      }
    ]
  },
  board_versions: {
    "ask": [
      {
        "board_id": "b1"
      }
    ],
    "gives": [
      [
        {
          "drawn_at": 1000,
          "elements": 2,
          "id": "v1",
          "kept_at": 1600,
          "reason": "auto"
        },
        {
          "drawn_at": 1000,
          "elements": 2,
          "id": "v1",
          "kept_at": 1600,
          "reason": "shrunk"
        },
        {
          "drawn_at": 1000,
          "elements": 2,
          "id": "v1",
          "kept_at": 1600,
          "reason": "replaced"
        },
        {
          "drawn_at": 1000,
          "elements": 2,
          "id": "v1",
          "kept_at": 1600,
          "reason": "set_aside"
        },
        {
          "drawn_at": 1000,
          "elements": 2,
          "id": "v1",
          "kept_at": 1600,
          "reason": "before_restore"
        }
      ]
    ]
  },
  restore_board_version: {
    "ask": [
      {
        "board_id": "b1",
        "version_id": "v1"
      }
    ],
    "gives": [
      {
        "files": [
          {
            "data_url": "data:image/png;base64,AAAA",
            "file_id": "f1",
            "mime": "image/png"
          }
        ],
        "id": "b1",
        "scene": "{\"elements\":[]}",
        "title": "Chat",
        "version": 3
      }
    ]
  },
  trash_board: {
    "ask": [
      {
        "id": "b1"
      }
    ],
    "gives": [
      null
    ]
  },
  trashed_boards: {
    "ask": [
      null
    ],
    "gives": [
      [
        {
          "attempt": null,
          "deleted_at": 2000,
          "elements": 2,
          "id": "b1",
          "title": "Chat",
          "updated_at": 1000,
          "version": 3
        }
      ]
    ]
  },
  restore_board: {
    "ask": [
      {
        "id": "b1"
      }
    ],
    "gives": [
      null
    ]
  },
  empty_trash: {
    "ask": [
      null
    ],
    "gives": [
      2
    ]
  },
  icon_packs: {
    "ask": [
      null
    ],
    "gives": [
      [
        {
          "added_at": 1000,
          "icons": 581,
          "id": "azure",
          "name": "Azure"
        },
        {
          "added_at": null,
          "icons": 0,
          "id": "azure",
          "name": "Azure"
        }
      ]
    ]
  },
  pack_icons: {
    "ask": [
      null
    ],
    "gives": [
      [
        {
          "id": "icon-azure-redis",
          "name": "Redis",
          "svg": "<svg></svg>"
        }
      ]
    ]
  },
  add_icon_pack: {
    "ask": [
      null
    ],
    "gives": [
      {
        "pack": {
          "added_at": 1000,
          "icons": 581,
          "id": "azure",
          "name": "Azure"
        },
        "skipped": [
          "Batch AI"
        ]
      },
      null
    ]
  },
  remove_icon_pack: {
    "ask": [
      {
        "id": "azure"
      }
    ],
    "gives": [
      null
    ]
  },
  open_pack_page: {
    "ask": [
      {
        "id": "azure"
      }
    ],
    "gives": [
      null
    ]
  },
  claude_status: {
    "ask": [
      null
    ],
    "gives": [
      {
        "credits": false,
        "paid_by": null,
        "program": "/opt/homebrew/bin/claude",
        "recorded": false,
        "requests_today": 3,
        "sign_in": {
          "is": "plan",
          "plan": "Max"
        }
      },
      {
        "credits": false,
        "paid_by": null,
        "program": "/opt/homebrew/bin/claude",
        "recorded": false,
        "requests_today": 3,
        "sign_in": {
          "is": "signed_out"
        }
      },
      {
        "credits": false,
        "paid_by": null,
        "program": "/opt/homebrew/bin/claude",
        "recorded": false,
        "requests_today": 3,
        "sign_in": {
          "is": "not_a_plan"
        }
      },
      {
        "credits": false,
        "paid_by": null,
        "program": "/opt/homebrew/bin/claude",
        "recorded": false,
        "requests_today": 3,
        "sign_in": {
          "is": "key_beside"
        }
      },
      {
        "credits": false,
        "paid_by": null,
        "program": "/opt/homebrew/bin/claude",
        "recorded": false,
        "requests_today": 3,
        "sign_in": {
          "is": "unknown"
        }
      },
      {
        "credits": true,
        "paid_by": "credits",
        "program": null,
        "recorded": false,
        "requests_today": 3,
        "sign_in": null
      },
      {
        "credits": true,
        "paid_by": "key",
        "program": null,
        "recorded": false,
        "requests_today": 3,
        "sign_in": null
      },
      {
        "credits": true,
        "paid_by": "unseen",
        "program": null,
        "recorded": false,
        "requests_today": 3,
        "sign_in": null
      },
      {
        "credits": false,
        "paid_by": null,
        "program": "/opt/homebrew/bin/claude",
        "recorded": true,
        "requests_today": 3,
        "sign_in": {
          "is": "plan",
          "plan": "Max"
        }
      }
    ]
  },
  retry_claude: {
    "ask": [
      null
    ],
    "gives": [
      {
        "credits": false,
        "paid_by": null,
        "program": "/opt/homebrew/bin/claude",
        "recorded": false,
        "requests_today": 3,
        "sign_in": {
          "is": "plan",
          "plan": "Max"
        }
      }
    ]
  },
  test_claude: {
    "ask": [
      null
    ],
    "gives": [
      {
        "answered_ms": 4200,
        "checked_ms": 400,
        "model": "claude-sonnet-5-6",
        "plan_confirmed": true,
        "text": "Yes, I am here."
      },
      {
        "answered_ms": 4200,
        "checked_ms": 400,
        "model": null,
        "plan_confirmed": false,
        "text": "Yes, I am here."
      }
    ]
  },
  open_claude_page: {
    "ask": [
      {
        "page": "install"
      },
      {
        "page": "usage"
      }
    ],
    "gives": [
      null
    ]
  },
  settings: {
    "ask": [
      null
    ],
    "gives": [
      {
        "board": "light",
        "boards": [
          {
            "id": "light",
            "name": "White"
          }
        ],
        "credits_noted": false,
        "effort": "medium",
        "efforts": [
          {
            "id": "medium",
            "name": "Standard"
          }
        ],
        "language": "en",
        "languages": [
          {
            "id": "en",
            "name": "English"
          }
        ],
        "model": "opus",
        "models": [
          {
            "id": "opus",
            "name": "Opus"
          }
        ],
        "theme": "dark",
        "themes": [
          {
            "id": "dark",
            "name": "Dark"
          }
        ],
        "tone": "normal",
        "tones": [
          {
            "id": "normal",
            "name": "Normal"
          }
        ]
      }
    ]
  },
  change_setting: {
    "ask": [
      {
        "key": "model",
        "value": "sonnet"
      }
    ],
    "gives": [
      {
        "board": "light",
        "boards": [
          {
            "id": "light",
            "name": "White"
          }
        ],
        "credits_noted": false,
        "effort": "medium",
        "efforts": [
          {
            "id": "medium",
            "name": "Standard"
          }
        ],
        "language": "en",
        "languages": [
          {
            "id": "en",
            "name": "English"
          }
        ],
        "model": "opus",
        "models": [
          {
            "id": "opus",
            "name": "Opus"
          }
        ],
        "theme": "dark",
        "themes": [
          {
            "id": "dark",
            "name": "Dark"
          }
        ],
        "tone": "normal",
        "tones": [
          {
            "id": "normal",
            "name": "Normal"
          }
        ]
      }
    ]
  },
  chat: {
    "ask": [
      {
        "board_id": "b1"
      }
    ],
    "gives": [
      [
        {
          "aim": "ask",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": null,
          "ready": null,
          "role": "learner",
          "stage": null,
          "state": null,
          "text": "What is slow?"
        },
        {
          "aim": "ask",
          "created_at": 1000,
          "ended": "cut",
          "id": "m1",
          "odd": false,
          "parts": {
            "p1": "e1"
          },
          "proposal": null,
          "ready": null,
          "role": "claude",
          "stage": null,
          "state": null,
          "text": "Look at [[p1|Links]]."
        },
        {
          "aim": "ask",
          "created_at": 1000,
          "ended": "stopped",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": null,
          "ready": null,
          "role": "claude",
          "stage": null,
          "state": null,
          "text": "Look at"
        },
        {
          "aim": "ask",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": true,
          "parts": {},
          "proposal": null,
          "ready": null,
          "role": "claude",
          "stage": null,
          "state": null,
          "text": "That is not about this design."
        },
        {
          "aim": "ask",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": {
            "dropped": 1,
            "edits": [
              {
                "do": "add",
                "group": "g1",
                "id": "n1",
                "kind": "event-log",
                "name": "Clicks",
                "near": "p1",
                "part": "Kafka",
                "why": "It holds the clicks."
              },
              {
                "do": "add",
                "group": null,
                "id": "n2",
                "kind": "event-log",
                "name": "",
                "near": null,
                "part": "Kafka",
                "why": "It holds the clicks."
              },
              {
                "do": "connect",
                "from": "p1",
                "label": "click",
                "later": true,
                "to": "n1",
                "why": "It holds the clicks."
              },
              {
                "do": "remove",
                "of": "c1",
                "why": "It holds the clicks."
              },
              {
                "do": "rename",
                "name": "Links",
                "of": "p1",
                "why": "It holds the clicks."
              },
              {
                "do": "swap",
                "kind": "cache",
                "of": "p1",
                "part": "Valkey",
                "why": "It holds the clicks."
              },
              {
                "do": "write",
                "text": "Clicks: 1,200 a second",
                "why": "It holds the clicks."
              },
              {
                "do": "comment",
                "of": "n1",
                "text": "keeps each click",
                "why": "It holds the clicks."
              },
              {
                "do": "add",
                "group": "g1",
                "id": "n1",
                "kind": "event-log",
                "name": "Clicks",
                "near": "p1",
                "part": "Kafka",
                "why": ""
              },
              {
                "do": "add",
                "group": null,
                "id": "n2",
                "kind": "event-log",
                "name": "",
                "near": null,
                "part": "Kafka",
                "why": ""
              },
              {
                "do": "connect",
                "from": "p1",
                "label": "click",
                "later": true,
                "to": "n1",
                "why": ""
              },
              {
                "do": "remove",
                "of": "c1",
                "why": ""
              },
              {
                "do": "rename",
                "name": "Links",
                "of": "p1",
                "why": ""
              },
              {
                "do": "swap",
                "kind": "cache",
                "of": "p1",
                "part": "Valkey",
                "why": ""
              },
              {
                "do": "write",
                "text": "Clicks: 1,200 a second",
                "why": ""
              },
              {
                "do": "comment",
                "of": "n1",
                "text": "keeps each click",
                "why": ""
              }
            ]
          },
          "ready": null,
          "role": "claude",
          "stage": null,
          "state": "open",
          "text": "Put a queue there."
        },
        {
          "aim": "ask",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": {
            "dropped": 0,
            "edits": [
              {
                "do": "remove",
                "of": "p1",
                "why": ""
              }
            ]
          },
          "ready": null,
          "role": "claude",
          "stage": null,
          "state": "applied",
          "text": "Put a queue there."
        },
        {
          "aim": "ask",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": {
            "dropped": 0,
            "edits": [
              {
                "do": "remove",
                "of": "p1",
                "why": ""
              }
            ]
          },
          "ready": null,
          "role": "claude",
          "stage": null,
          "state": "discarded",
          "text": "Put a queue there."
        },
        {
          "aim": "ask",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": {
            "dropped": 2,
            "edits": []
          },
          "ready": null,
          "role": "claude",
          "stage": null,
          "state": "open",
          "text": "Put a queue there."
        },
        {
          "aim": "ask",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": null,
          "ready": null,
          "role": "claude",
          "stage": 4,
          "state": null,
          "text": "The way of a post is there."
        },
        {
          "aim": "review",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": null,
          "ready": true,
          "role": "claude",
          "stage": 4,
          "state": null,
          "text": "The way of a post is there."
        },
        {
          "aim": "review",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": null,
          "ready": false,
          "role": "claude",
          "stage": 4,
          "state": null,
          "text": "The way of a post is there."
        },
        {
          "aim": "review",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": null,
          "ready": null,
          "role": "claude",
          "stage": 4,
          "state": null,
          "text": "The way of a post is there."
        },
        {
          "aim": "solve",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": null,
          "ready": null,
          "role": "claude",
          "stage": 4,
          "state": null,
          "text": "The way of a post is there."
        },
        {
          "aim": "compare",
          "created_at": 1000,
          "ended": "whole",
          "id": "m1",
          "odd": false,
          "parts": {},
          "proposal": null,
          "ready": null,
          "role": "claude",
          "stage": 4,
          "state": null,
          "text": "The way of a post is there."
        }
      ]
    ]
  },
  clear_chat: {
    "ask": [
      {
        "board_id": "b1"
      }
    ],
    "gives": [
      null
    ]
  },
  send_chat: {
    "ask": [
      {
        "about": null,
        "board_id": "b1",
        "design": {
          "drawn": [
            {
              "element": "e3",
              "group": null,
              "id": "b1",
              "label": "Click",
              "shape": "box"
            }
          ],
          "groups": [
            {
              "element": "e2",
              "group": null,
              "id": "g1",
              "kind": "Region",
              "label": "Region",
              "note": ""
            }
          ],
          "links": [
            {
              "element": "e4",
              "from": "p1",
              "heads": "end",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "start",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "both",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "none",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            }
          ],
          "pieces": [
            {
              "comment": "may forget it",
              "details": [
                "held seats"
              ],
              "element": "e1",
              "group": "g1",
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": "Redis"
            },
            {
              "details": [],
              "element": "e1",
              "group": null,
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": null
            }
          ],
          "selected": [
            "p1"
          ]
        },
        "explains": false,
        "request_id": "q1",
        "text": "What is slow?"
      },
      {
        "about": {
          "aim": "ask",
          "another": false,
          "print": null,
          "stage": 4
        },
        "board_id": "b1",
        "design": {
          "drawn": [
            {
              "element": "e3",
              "group": null,
              "id": "b1",
              "label": "Click",
              "shape": "box"
            }
          ],
          "groups": [
            {
              "element": "e2",
              "group": null,
              "id": "g1",
              "kind": "Region",
              "label": "Region",
              "note": ""
            }
          ],
          "links": [
            {
              "element": "e4",
              "from": "p1",
              "heads": "end",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "start",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "both",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "none",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            }
          ],
          "pieces": [
            {
              "comment": "may forget it",
              "details": [
                "held seats"
              ],
              "element": "e1",
              "group": "g1",
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": "Redis"
            },
            {
              "details": [],
              "element": "e1",
              "group": null,
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": null
            }
          ],
          "selected": [
            "p1"
          ]
        },
        "explains": true,
        "request_id": "q1",
        "text": "What is slow?"
      },
      {
        "about": {
          "aim": "review",
          "another": false,
          "print": "4-1a2b3c",
          "stage": 4
        },
        "board_id": "b1",
        "design": {
          "drawn": [
            {
              "element": "e3",
              "group": null,
              "id": "b1",
              "label": "Click",
              "shape": "box"
            }
          ],
          "groups": [
            {
              "element": "e2",
              "group": null,
              "id": "g1",
              "kind": "Region",
              "label": "Region",
              "note": ""
            }
          ],
          "links": [
            {
              "element": "e4",
              "from": "p1",
              "heads": "end",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "start",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "both",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "none",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            }
          ],
          "pieces": [
            {
              "comment": "may forget it",
              "details": [
                "held seats"
              ],
              "element": "e1",
              "group": "g1",
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": "Redis"
            },
            {
              "details": [],
              "element": "e1",
              "group": null,
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": null
            }
          ],
          "selected": [
            "p1"
          ]
        },
        "explains": false,
        "request_id": "q1",
        "text": "What is slow?"
      },
      {
        "about": {
          "aim": "solve",
          "another": true,
          "print": null,
          "stage": 4
        },
        "board_id": "b1",
        "design": {
          "drawn": [
            {
              "element": "e3",
              "group": null,
              "id": "b1",
              "label": "Click",
              "shape": "box"
            }
          ],
          "groups": [
            {
              "element": "e2",
              "group": null,
              "id": "g1",
              "kind": "Region",
              "label": "Region",
              "note": ""
            }
          ],
          "links": [
            {
              "element": "e4",
              "from": "p1",
              "heads": "end",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "start",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "both",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "none",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            }
          ],
          "pieces": [
            {
              "comment": "may forget it",
              "details": [
                "held seats"
              ],
              "element": "e1",
              "group": "g1",
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": "Redis"
            },
            {
              "details": [],
              "element": "e1",
              "group": null,
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": null
            }
          ],
          "selected": [
            "p1"
          ]
        },
        "explains": false,
        "request_id": "q1",
        "text": "What is slow?"
      },
      {
        "about": {
          "aim": "compare",
          "another": false,
          "print": "4-1a2b3c",
          "stage": 4
        },
        "board_id": "b1",
        "design": {
          "drawn": [
            {
              "element": "e3",
              "group": null,
              "id": "b1",
              "label": "Click",
              "shape": "box"
            }
          ],
          "groups": [
            {
              "element": "e2",
              "group": null,
              "id": "g1",
              "kind": "Region",
              "label": "Region",
              "note": ""
            }
          ],
          "links": [
            {
              "element": "e4",
              "from": "p1",
              "heads": "end",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "start",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "both",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "none",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            }
          ],
          "pieces": [
            {
              "comment": "may forget it",
              "details": [
                "held seats"
              ],
              "element": "e1",
              "group": "g1",
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": "Redis"
            },
            {
              "details": [],
              "element": "e1",
              "group": null,
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": null
            }
          ],
          "selected": [
            "p1"
          ]
        },
        "explains": false,
        "request_id": "q1",
        "text": "What is slow?"
      },
      {
        "about": {
          "aim": "teach",
          "another": false,
          "print": "4-1a2b3c",
          "stage": 4
        },
        "board_id": "b1",
        "design": {
          "drawn": [
            {
              "element": "e3",
              "group": null,
              "id": "b1",
              "label": "Click",
              "shape": "box"
            }
          ],
          "groups": [
            {
              "element": "e2",
              "group": null,
              "id": "g1",
              "kind": "Region",
              "label": "Region",
              "note": ""
            }
          ],
          "links": [
            {
              "element": "e4",
              "from": "p1",
              "heads": "end",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "start",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "both",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            },
            {
              "element": "e4",
              "from": "p1",
              "heads": "none",
              "id": "c1",
              "label": "read",
              "later": false,
              "to": "b1"
            }
          ],
          "pieces": [
            {
              "comment": "may forget it",
              "details": [
                "held seats"
              ],
              "element": "e1",
              "group": "g1",
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": "Redis"
            },
            {
              "details": [],
              "element": "e1",
              "group": null,
              "id": "p1",
              "label": "Links",
              "note": "",
              "part": "Cache",
              "technology": null
            }
          ],
          "selected": [
            "p1"
          ]
        },
        "explains": false,
        "request_id": "q1",
        "text": "What is slow?"
      }
    ],
    "gives": [
      {
        "left_out": 2,
        "messages": [
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "learner",
            "stage": null,
            "state": null,
            "text": "What is slow?"
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "cut",
            "id": "m1",
            "odd": false,
            "parts": {
              "p1": "e1"
            },
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": null,
            "text": "Look at [[p1|Links]]."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "stopped",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": null,
            "text": "Look at"
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": true,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": null,
            "text": "That is not about this design."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": {
              "dropped": 1,
              "edits": [
                {
                  "do": "add",
                  "group": "g1",
                  "id": "n1",
                  "kind": "event-log",
                  "name": "Clicks",
                  "near": "p1",
                  "part": "Kafka",
                  "why": "It holds the clicks."
                },
                {
                  "do": "add",
                  "group": null,
                  "id": "n2",
                  "kind": "event-log",
                  "name": "",
                  "near": null,
                  "part": "Kafka",
                  "why": "It holds the clicks."
                },
                {
                  "do": "connect",
                  "from": "p1",
                  "label": "click",
                  "later": true,
                  "to": "n1",
                  "why": "It holds the clicks."
                },
                {
                  "do": "remove",
                  "of": "c1",
                  "why": "It holds the clicks."
                },
                {
                  "do": "rename",
                  "name": "Links",
                  "of": "p1",
                  "why": "It holds the clicks."
                },
                {
                  "do": "swap",
                  "kind": "cache",
                  "of": "p1",
                  "part": "Valkey",
                  "why": "It holds the clicks."
                },
                {
                  "do": "write",
                  "text": "Clicks: 1,200 a second",
                  "why": "It holds the clicks."
                },
                {
                  "do": "comment",
                  "of": "n1",
                  "text": "keeps each click",
                  "why": "It holds the clicks."
                },
                {
                  "do": "add",
                  "group": "g1",
                  "id": "n1",
                  "kind": "event-log",
                  "name": "Clicks",
                  "near": "p1",
                  "part": "Kafka",
                  "why": ""
                },
                {
                  "do": "add",
                  "group": null,
                  "id": "n2",
                  "kind": "event-log",
                  "name": "",
                  "near": null,
                  "part": "Kafka",
                  "why": ""
                },
                {
                  "do": "connect",
                  "from": "p1",
                  "label": "click",
                  "later": true,
                  "to": "n1",
                  "why": ""
                },
                {
                  "do": "remove",
                  "of": "c1",
                  "why": ""
                },
                {
                  "do": "rename",
                  "name": "Links",
                  "of": "p1",
                  "why": ""
                },
                {
                  "do": "swap",
                  "kind": "cache",
                  "of": "p1",
                  "part": "Valkey",
                  "why": ""
                },
                {
                  "do": "write",
                  "text": "Clicks: 1,200 a second",
                  "why": ""
                },
                {
                  "do": "comment",
                  "of": "n1",
                  "text": "keeps each click",
                  "why": ""
                }
              ]
            },
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": "open",
            "text": "Put a queue there."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": {
              "dropped": 0,
              "edits": [
                {
                  "do": "remove",
                  "of": "p1",
                  "why": ""
                }
              ]
            },
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": "applied",
            "text": "Put a queue there."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": {
              "dropped": 0,
              "edits": [
                {
                  "do": "remove",
                  "of": "p1",
                  "why": ""
                }
              ]
            },
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": "discarded",
            "text": "Put a queue there."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": {
              "dropped": 2,
              "edits": []
            },
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": "open",
            "text": "Put a queue there."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "review",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": true,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "review",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": false,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "review",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "solve",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "compare",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          }
        ],
        "taught": false
      },
      {
        "left_out": 0,
        "messages": [
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "learner",
            "stage": null,
            "state": null,
            "text": "What is slow?"
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "cut",
            "id": "m1",
            "odd": false,
            "parts": {
              "p1": "e1"
            },
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": null,
            "text": "Look at [[p1|Links]]."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "stopped",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": null,
            "text": "Look at"
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": true,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": null,
            "text": "That is not about this design."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": {
              "dropped": 1,
              "edits": [
                {
                  "do": "add",
                  "group": "g1",
                  "id": "n1",
                  "kind": "event-log",
                  "name": "Clicks",
                  "near": "p1",
                  "part": "Kafka",
                  "why": "It holds the clicks."
                },
                {
                  "do": "add",
                  "group": null,
                  "id": "n2",
                  "kind": "event-log",
                  "name": "",
                  "near": null,
                  "part": "Kafka",
                  "why": "It holds the clicks."
                },
                {
                  "do": "connect",
                  "from": "p1",
                  "label": "click",
                  "later": true,
                  "to": "n1",
                  "why": "It holds the clicks."
                },
                {
                  "do": "remove",
                  "of": "c1",
                  "why": "It holds the clicks."
                },
                {
                  "do": "rename",
                  "name": "Links",
                  "of": "p1",
                  "why": "It holds the clicks."
                },
                {
                  "do": "swap",
                  "kind": "cache",
                  "of": "p1",
                  "part": "Valkey",
                  "why": "It holds the clicks."
                },
                {
                  "do": "write",
                  "text": "Clicks: 1,200 a second",
                  "why": "It holds the clicks."
                },
                {
                  "do": "comment",
                  "of": "n1",
                  "text": "keeps each click",
                  "why": "It holds the clicks."
                },
                {
                  "do": "add",
                  "group": "g1",
                  "id": "n1",
                  "kind": "event-log",
                  "name": "Clicks",
                  "near": "p1",
                  "part": "Kafka",
                  "why": ""
                },
                {
                  "do": "add",
                  "group": null,
                  "id": "n2",
                  "kind": "event-log",
                  "name": "",
                  "near": null,
                  "part": "Kafka",
                  "why": ""
                },
                {
                  "do": "connect",
                  "from": "p1",
                  "label": "click",
                  "later": true,
                  "to": "n1",
                  "why": ""
                },
                {
                  "do": "remove",
                  "of": "c1",
                  "why": ""
                },
                {
                  "do": "rename",
                  "name": "Links",
                  "of": "p1",
                  "why": ""
                },
                {
                  "do": "swap",
                  "kind": "cache",
                  "of": "p1",
                  "part": "Valkey",
                  "why": ""
                },
                {
                  "do": "write",
                  "text": "Clicks: 1,200 a second",
                  "why": ""
                },
                {
                  "do": "comment",
                  "of": "n1",
                  "text": "keeps each click",
                  "why": ""
                }
              ]
            },
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": "open",
            "text": "Put a queue there."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": {
              "dropped": 0,
              "edits": [
                {
                  "do": "remove",
                  "of": "p1",
                  "why": ""
                }
              ]
            },
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": "applied",
            "text": "Put a queue there."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": {
              "dropped": 0,
              "edits": [
                {
                  "do": "remove",
                  "of": "p1",
                  "why": ""
                }
              ]
            },
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": "discarded",
            "text": "Put a queue there."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": {
              "dropped": 2,
              "edits": []
            },
            "ready": null,
            "role": "claude",
            "stage": null,
            "state": "open",
            "text": "Put a queue there."
          },
          {
            "aim": "ask",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "review",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": true,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "review",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": false,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "review",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "solve",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          },
          {
            "aim": "compare",
            "created_at": 1000,
            "ended": "whole",
            "id": "m1",
            "odd": false,
            "parts": {},
            "proposal": null,
            "ready": null,
            "role": "claude",
            "stage": 4,
            "state": null,
            "text": "The way of a post is there."
          }
        ],
        "taught": true
      },
      {
        "left_out": 0,
        "messages": [],
        "taught": false
      }
    ]
  },
  stop_chat: {
    "ask": [
      {
        "request_id": "q1"
      }
    ],
    "gives": [
      null
    ]
  },
  settle_proposal: {
    "ask": [
      {
        "message_id": "m1",
        "state": "applied"
      },
      {
        "message_id": "m1",
        "state": "discarded"
      }
    ],
    "gives": [
      null
    ]
  },
  teaching: {
    "ask": [
      {
        "board_id": "b1",
        "stage": 6
      }
    ],
    "gives": [
      {
        "made_at": 2000,
        "print": "6-1a2b3c",
        "stage": 6,
        "steps": [
          {
            "if_not": "A save would wipe out the one before.",
            "scene": null,
            "show": [
              "e1",
              "e3",
              "e4"
            ],
            "theory": "One to many.",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": "Somebody wants an older one back."
          },
          {
            "if_not": "",
            "scene": null,
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "is": "things",
              "link": {
                "from": "File",
                "to": "Version",
                "words": "has many"
              },
              "things": [
                {
                  "fields": [
                    "id"
                  ],
                  "name": "File"
                }
              ]
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "is": "things",
              "link": null,
              "things": [
                {
                  "fields": [
                    "id"
                  ],
                  "name": "File"
                }
              ]
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "asks": "POST /uploads",
              "from": "File",
              "gets": "201, upload id",
              "is": "call",
              "to": "Version"
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "from": "File",
              "is": "flow",
              "to": "Version",
              "words": "Is chunk 7 missing?"
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "is": "lines",
              "lines": [
                "100 M changes a day",
                "/ 86,400 s"
              ]
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          }
        ]
      },
      {
        "made_at": 2000,
        "print": null,
        "stage": 6,
        "steps": [
          {
            "if_not": "A save would wipe out the one before.",
            "scene": null,
            "show": [
              "e1",
              "e3",
              "e4"
            ],
            "theory": "One to many.",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": "Somebody wants an older one back."
          },
          {
            "if_not": "",
            "scene": null,
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "is": "things",
              "link": {
                "from": "File",
                "to": "Version",
                "words": "has many"
              },
              "things": [
                {
                  "fields": [
                    "id"
                  ],
                  "name": "File"
                }
              ]
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "is": "things",
              "link": null,
              "things": [
                {
                  "fields": [
                    "id"
                  ],
                  "name": "File"
                }
              ]
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "asks": "POST /uploads",
              "from": "File",
              "gets": "201, upload id",
              "is": "call",
              "to": "Version"
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "from": "File",
              "is": "flow",
              "to": "Version",
              "words": "Is chunk 7 missing?"
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          },
          {
            "if_not": "",
            "scene": {
              "is": "lines",
              "lines": [
                "100 M changes a day",
                "/ 86,400 s"
              ]
            },
            "show": [],
            "theory": "",
            "title": "A file has versions",
            "what": "Each save makes one.",
            "why": ""
          }
        ]
      },
      null
    ]
  },
  challenges: {
    "ask": [
      null
    ],
    "gives": [
      [
        {
          "brief": "Design short links.",
          "difficulty": "easy",
          "going": {
            "board_id": "b1",
            "finished": false,
            "stage": 3
          },
          "id": "url-shortener",
          "own": false,
          "title": "URL shortener"
        },
        {
          "brief": "Design short links.",
          "difficulty": "easy",
          "going": {
            "board_id": "b1",
            "finished": true,
            "stage": 3
          },
          "id": "url-shortener",
          "own": false,
          "title": "URL shortener"
        },
        {
          "brief": "Design short links.",
          "difficulty": "easy",
          "going": null,
          "id": "url-shortener",
          "own": true,
          "title": "URL shortener"
        }
      ]
    ]
  },
  start_challenge: {
    "ask": [
      {
        "id": "url-shortener"
      }
    ],
    "gives": [
      {
        "attempt": {
          "finished": false,
          "stage": 1,
          "title": "URL shortener"
        },
        "deleted_at": null,
        "elements": 0,
        "id": "b1",
        "title": "URL shortener",
        "updated_at": 1000,
        "version": 0
      }
    ]
  },
  attempt: {
    "ask": [
      {
        "board_id": "b1"
      }
    ],
    "gives": [
      {
        "answers": [
          {
            "judged": null,
            "ready": null,
            "solved": false,
            "text": "Short links",
            "version": 1
          },
          {
            "judged": "1-1a2b3c",
            "ready": true,
            "solved": true,
            "text": "Short links",
            "version": 1
          },
          {
            "judged": null,
            "ready": false,
            "solved": false,
            "text": "Short links",
            "version": 1
          }
        ],
        "board_id": "b1",
        "brief": "Design short links.",
        "compared": null,
        "difficulty": "medium",
        "finished_at": null,
        "question": "url-shortener",
        "questions": [
          "What must it do?"
        ],
        "stage": 1,
        "title": "URL shortener"
      },
      {
        "answers": [
          {
            "judged": null,
            "ready": null,
            "solved": false,
            "text": "Short links",
            "version": 1
          },
          {
            "judged": "1-1a2b3c",
            "ready": true,
            "solved": true,
            "text": "Short links",
            "version": 1
          },
          {
            "judged": null,
            "ready": false,
            "solved": false,
            "text": "Short links",
            "version": 1
          }
        ],
        "board_id": "b1",
        "brief": "Design short links.",
        "compared": "9-1a2b3c",
        "difficulty": "medium",
        "finished_at": 2000,
        "question": "url-shortener",
        "questions": [
          "What must it do?"
        ],
        "stage": 1,
        "title": "URL shortener"
      },
      null
    ]
  },
  open_stage: {
    "ask": [
      {
        "board_id": "b1",
        "stage": 3
      }
    ],
    "gives": [
      null
    ]
  },
  mark_solved: {
    "ask": [
      {
        "board_id": "b1",
        "stage": 3
      }
    ],
    "gives": [
      null
    ]
  },
  finish_question: {
    "ask": [
      {
        "board_id": "b1",
        "finished": true
      },
      {
        "board_id": "b1",
        "finished": false
      }
    ],
    "gives": [
      null
    ]
  },
  save_answer: {
    "ask": [
      {
        "base_version": 0,
        "board_id": "b1",
        "stage": 2,
        "text": "40 a second"
      }
    ],
    "gives": [
      {
        "version": 1
      }
    ]
  },
  marking_guide: {
    "ask": [
      {
        "board_id": "b1"
      }
    ],
    "gives": [
      {
        "deep_dives": [
          {
            "covers": [
              "No two links alike"
            ],
            "title": "Keys"
          }
        ],
        "stages": [
          {
            "covers": [
              "Reads outnumber writes"
            ],
            "mistakes": [
              "No numbers"
            ]
          }
        ]
      }
    ]
  },
  write_challenge: {
    "ask": [
      {
        "question": "A parking garage",
        "request_id": "w1"
      }
    ],
    "gives": [
      {
        "brief": "Design short links.",
        "difficulty": "easy",
        "going": null,
        "id": "url-shortener",
        "own": true,
        "title": "URL shortener"
      },
      null
    ]
  },
  remove_challenge: {
    "ask": [
      {
        "id": "c1"
      }
    ],
    "gives": [
      null
    ]
  },
};

export const events: EventSamples = {
  edit: [
    "undo"
  ],
  "open-settings": [
    null
  ],
  "chat-text": [
    {
      "again": false,
      "request_id": "q1",
      "text": "Use "
    },
    {
      "again": true,
      "request_id": "q1",
      "text": ""
    }
  ],
};
