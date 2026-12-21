import type { PetFlavor, PetRoom } from "@/lib/cinema-pet";

/** Distinct toppings and costume emblems, not only palette swaps. Face stays unobscured. */
export function PetFlavorDetails({ flavor }: { flavor: PetFlavor }) {
  return (
    <g className="pet-flavor-details" data-flavor-details={flavor}>
      {flavor === "caramel" && (
        <>
          <path
            d="M103 94q5-23 30-17 17-23 37-8 22-10 40 5l9 19q-13-11-17 5t-12 1q-2-21-14-12t-17-3q-6-13-15 3t-16 0q-10-8-25 7"
            fill="#ad5827"
            stroke="#f7c270"
            strokeWidth="2"
          />
          <path
            d="M111 89q13-12 26-5m20-9q14-6 23 3m18 3 8 6"
            stroke="#ffe8a4"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          <g transform="translate(160 201)">
            <path d="m-14-5-10-7v24l10-7m28-10 10-7v24L14 5" fill="#f4ba5e" />
            <rect
              x="-14"
              y="-10"
              width="28"
              height="20"
              rx="7"
              fill="#a95025"
              stroke="#ffe5a5"
              strokeWidth="2"
            />
            <path d="m-8-6 15 12" stroke="#f7c270" strokeWidth="3" />
          </g>
        </>
      )}
      {flavor === "salt" && (
        <>
          <g fill="#fffefa" stroke="#a5dce8" strokeWidth="1.2">
            {[
              [110, 94],
              [140, 78],
              [179, 72],
              [210, 92],
              [101, 136],
              [220, 133],
            ].map(([x, y], i) => (
              <path key={i} d={`M${x} ${y - 5}l5 4-2 6-7-1-1-5z`} />
            ))}
          </g>
          <path
            d="M124 178q36 14 73 0l-7 8q-30 16-58 0z"
            fill="#def6fa"
            stroke="#73bece"
          />
          <g
            transform="translate(161 201)"
            fill="none"
            stroke="#ddfaff"
            strokeWidth="2.5"
          >
            <circle r="11" fill="#398a9e" />
            <path d="M0-8v15m-8-5q8 9 16 0M-6-2H6" />
            <circle cy="-8" r="2" />
          </g>
        </>
      )}
      {flavor === "cheese" && (
        <>
          <g fill="#dc812a" opacity=".75">
            {[
              [110, 91],
              [132, 77],
              [159, 65],
              [189, 74],
              [209, 95],
              [100, 137],
              [218, 144],
            ].map(([x, y], i) => (
              <g key={i}>
                <circle cx={x} cy={y} r="2" />
                <circle cx={x + 5} cy={y + 5} r="1" />
              </g>
            ))}
          </g>
          <path
            d="m115 173-14 40 27 12-2-36m79-16 14 40-24 12 1-36"
            fill="#edaa28"
            stroke="#ffe186"
            strokeWidth="2"
          />
          <path
            d="m146 210 16-24 17 24z"
            fill="#ffd666"
            stroke="#a96520"
            strokeWidth="2"
          />
          <g fill="#d18a23">
            <circle cx="161" cy="200" r="3" />
            <circle cx="169" cy="206" r="2" />
          </g>
        </>
      )}
      {flavor === "chocolate" && (
        <>
          <path
            d="M99 97q0-30 32-25 17-25 41-7 31-12 46 15l4 24q-10 13-15-5t-15-2q-9 11-13-5t-17-6q-15 15-20 0t-26 9q-10 12-17 2"
            fill="#543129"
            stroke="#c28c62"
            strokeWidth="2"
          />
          <path
            d="M108 84q10-9 22-6m24-6q12-5 21 2m22 7 10 9"
            stroke="#f3d4a1"
            strokeOpacity=".6"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
          <g transform="translate(160 201) rotate(-12)" stroke="#efcb9d">
            <rect
              x="-14"
              y="-12"
              width="28"
              height="24"
              rx="3"
              fill="#5b352d"
              strokeWidth="2"
            />
            <path d="M0-12v24M-14 0h28" strokeWidth="2" />
          </g>
        </>
      )}
      {flavor === "berry" && (
        <>
          <path
            d="M100 94q9-26 31-18 15-25 39-9 28-12 45 18l3 16q-17-8-22-1t-15-6q-7-12-18-3t-21-5q-15-9-24 5t-18 3"
            fill="#ac497c"
            stroke="#ffd0e4"
            strokeWidth="2"
          />
          <g transform="translate(211 84)">
            <path
              d="M0 0q-18-27-22-5Q-7 2 0 0m0 0q23-28 23-5Q9 3 0 0"
              fill="#6a9c6b"
              stroke="#b4d596"
            />
            <g fill="#d34a84" stroke="#ffe1ed">
              {[
                [-6, 0],
                [5, 1],
                [-1, 9],
              ].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="7" />
              ))}
            </g>
            <g fill="#ffb4d0">
              <circle cx="-8" cy="-2" r="2" />
              <circle cx="4" cy="-2" r="2" />
            </g>
          </g>
          <g fill="#c74b84" stroke="#ffe1ed">
            <circle cx="153" cy="199" r="7" />
            <circle cx="166" cy="202" r="8" />
          </g>
          <path d="m159 194-4-12q13 1 12 12" fill="#73a577" />
        </>
      )}
      {flavor === "rainbow" && (
        <>
          {["#ef9fbd", "#a0d5f1", "#c4b3ee", "#a8dcb4", "#ffdd80"].map(
            (color, i) => (
              <g key={color} fill={color} stroke="#fff6df" strokeWidth="1.5">
                <ellipse
                  cx={112 + i * 23}
                  cy={85 - Math.sin(i) * 13}
                  rx="14"
                  ry="12"
                />
                <path
                  d={`m${101 + i * 23} ${106 - Math.sin(i) * 14} 4 4`}
                  stroke={color}
                  strokeWidth="3"
                />
              </g>
            ),
          )}
          <g strokeWidth="3" strokeLinecap="round">
            <path d="m98 123 4-2m117 13 3 4" stroke="#98d8f2" />
            <path d="m111 151 3 2m98-45 3-3" stroke="#f6b7cc" />
          </g>
          <path
            d="m160 186 5 10 12 2-9 8 2 12-10-6-10 6 2-12-9-8 12-2z"
            fill="#b6e8d3"
            stroke="#fff6d8"
            strokeWidth="2"
          />
        </>
      )}
    </g>
  );
}

export function PetRoomDetails({ room }: { room?: PetRoom }) {
  if (!room) return null;
  return (
    <g
      className="pet-earned-room"
      data-room={`${room.lighting}-${room.sound}-${room.decor}`}
    >
      {room.lighting > 0 && (
        <g data-room-lighting={room.lighting}>
          <path
            d="m26 34 40 151 66-14L44 30m248 4-40 151-66-14 88-141"
            fill="#f8d992"
            opacity={0.035 + room.lighting * 0.018}
          />
          <g fill="#51486b" stroke="#e3c780" strokeWidth="2">
            <path d="m19 31 21-7 10 15-21 7zm252-7 21 7-8 15-22-7z" />
          </g>
          {room.lighting >= 2 && (
            <path
              d="M49 23h222"
              stroke="#c4b3e5"
              strokeWidth="2"
              strokeDasharray={room.lighting >= 4 ? "2 7" : "0"}
            />
          )}
          {room.lighting >= 3 && (
            <g fill="#ffe6a5">
              <circle cx="80" cy="24" r="3" />
              <circle cx="242" cy="24" r="3" />
            </g>
          )}
        </g>
      )}
      {room.sound > 0 && (
        <g
          data-room-sound={room.sound}
          fill="#2b3047"
          stroke="#9faace"
          strokeWidth="1.4"
        >
          {[34, 263].map((x) => (
            <g key={x}>
              <rect x={x} y="180" width="23" height="48" rx="5" />
              <circle
                cx={x + 11.5}
                cy="210"
                r={7 + room.sound / 2}
                fill="#161d30"
              />
              <circle cx={x + 11.5} cy="191" r="4" fill="#7d88ac" />
              {room.sound >= 3 && (
                <circle cx={x + 11.5} cy="210" r="3" fill="#c4a5db" />
              )}
            </g>
          ))}
          {room.sound >= 2 && (
            <g transform="translate(48 152)">
              <path d="M0 0v19m0-19 13-3v18" fill="none" />
              <ellipse cx="-4" cy="19" rx="4" ry="3" />
              <ellipse cx="9" cy="15" rx="4" ry="3" />
            </g>
          )}
          {room.sound >= 4 && (
            <circle cx="271" cy="157" r="12" fill="#171c2c" />
          )}
        </g>
      )}
      {room.decor > 0 && (
        <g data-room-decor={room.decor}>
          <ellipse
            cx="160"
            cy="251"
            rx={100 + room.decor * 3}
            ry="16"
            fill="#9f6a88"
            opacity=".35"
            stroke="#e1b3a5"
            strokeWidth="1.5"
          />
          {room.decor >= 2 && (
            <g fill="#83aa8d" stroke="#b6cfa3">
              <path d="m62 215-7-49q24 10 9 23 24-8 13 11l-13 15" />
              <path d="M51 209h23l-4 21H55z" fill="#b58976" />
            </g>
          )}
          {room.decor >= 3 && (
            <g fill="#e0bc76" stroke="#fff0c6">
              <path d="m255 102 4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" />
              <path d="M255 126v17m-9 0h18" />
            </g>
          )}
          {room.decor >= 4 && (
            <g fill="#9e667e" stroke="#d9a6b2">
              <path d="M31 62q30 10 18 67l-18 12zm258 0q-30 10-18 67l18 12z" />
            </g>
          )}
        </g>
      )}
    </g>
  );
}
