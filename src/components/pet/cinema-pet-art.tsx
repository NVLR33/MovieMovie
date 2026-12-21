"use client";

import { useId, type CSSProperties } from "react";
import { petProgress, petStageName, type PetBranch } from "@/lib/cinema-pet";
import { PET_FLAVORS, type PetFlavor, type PetRoom } from "@/lib/cinema-pet";
import { PetFlavorDetails, PetRoomDetails } from "./pet-flavor-details";
import type { PetInteraction } from "@/lib/pet-companion";

type Props = {
  flavor?: PetFlavor | null;
  room?: PetRoom;
  experience: number;
  branch: PetBranch;
  accessory?: string;
  name?: string;
  reaction?: PetInteraction;
  animated?: boolean;
  scene?: boolean;
};
/** Layered vector character: twelve earned silhouettes, equipment and bounded reaction poses. */
export default function CinemaPetArt({
  experience,
  flavor,
  room,
  branch,
  accessory = "none",
  name = "Поппи",
  reaction = "idle",
  animated = false,
  scene = false,
}: Props) {
  const id = useId().replace(/:/g, "");
  const { stage, level } = petProgress(experience);
  const chosenFlavor =
    level === 12 ? PET_FLAVORS.find((item) => item.id === flavor) : undefined;
  const puffy = level >= 3,
    monster = branch === "monster" && level >= 10;
  const asleep = reaction === "doze",
    delighted = reaction === "love" || reaction === "celebrate";
  const grad = (value: string) => `url(#pet-${value}-${id})`;
  const puff =
    level === 3
      ? "M111 148c-23-8-23-35-6-44-6-25 15-39 34-30 11-24 39-22 48 0 25-11 45 7 39 29 22 14 16 40-4 45 1 22-24 33-40 19-15 19-44 16-52-2-19 10-30-5-19-17z"
      : "M100 143c-24-4-24-37-5-44-12-28 18-45 36-33 8-32 45-33 57-4 30-18 58 7 46 32 29 13 24 47 0 53 5 29-27 46-47 29-20 24-58 17-64-6-17 10-35-6-23-27z";
  return (
    <svg
      viewBox="0 0 320 280"
      className={`cinema-pet-art pet-art-stage-${stage} ${animated ? "pet-art-animated" : "pet-art-still"}`}
      style={
        chosenFlavor
          ? ({
              "--pet-fur-light": chosenFlavor.light,
              "--pet-fur-mid": chosenFlavor.mid,
              "--pet-fur-dark": chosenFlavor.dark,
              "--pet-accent": chosenFlavor.accent,
            } as CSSProperties)
          : undefined
      }
      data-flavor={chosenFlavor?.id ?? "classic"}
      data-form={level}
      data-branch={branch}
      data-reaction={reaction}
      data-accessory={accessory}
      role="img"
      aria-label={`${name} — ${petStageName(experience, branch)}, уровень ${level}${chosenFlavor ? `, ${chosenFlavor.label}` : ""}`}
    >
      <defs>
        <radialGradient id={`pet-glow-${id}`}>
          <stop stopColor="var(--pet-accent, #b79aff)" stopOpacity=".28" />
          <stop
            offset="1"
            stopColor="var(--pet-accent, #b79aff)"
            stopOpacity="0"
          />
        </radialGradient>
        <linearGradient
          id={`pet-kernel-${id}`}
          x1="15%"
          y1="0%"
          x2="80%"
          y2="100%"
        >
          <stop stopColor="var(--pet-fur-light, #fff4cb)" />
          <stop offset=".52" stopColor="var(--pet-fur-mid, #f4cf88)" />
          <stop offset="1" stopColor="var(--pet-fur-dark, #cf904e)" />
        </linearGradient>
        <linearGradient id={`pet-bucket-${id}`} x2="90%" y2="100%">
          <stop stopColor="var(--pet-accent, #b79aff)" />
          <stop offset="1" stopColor="var(--pet-coat, #554279)" />
        </linearGradient>
        <linearGradient id={`pet-glass-${id}`} x2="100%" y2="100%">
          <stop stopColor="#e7faff" stopOpacity=".55" />
          <stop offset=".5" stopColor="#b3defb" stopOpacity=".06" />
          <stop offset="1" stopColor="#c3efff" stopOpacity=".2" />
        </linearGradient>
        <radialGradient id={`pet-shadow-${id}`}>
          <stop stopColor="#090a18" stopOpacity=".7" />
          <stop offset="1" stopColor="#090a18" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="160" cy="145" rx="146" ry="122" fill={grad("glow")} />
      {scene && (
        <g
          className="pet-room-detail"
          fill="none"
          stroke="var(--pet-accent, #b79aff)"
          strokeOpacity=".2"
        >
          <rect x="33" y="34" width="254" height="178" rx="15" />
          <path d="M47 50h30m-30 0v24m226-24h-30m30 0v24M54 225h212M72 233h176" />
          {[62, 112, 162, 212, 262].map((x) => (
            <rect
              key={x}
              x={x}
              y="244"
              width="20"
              height="4"
              rx="2"
              fill="var(--pet-accent, #b79aff)"
              fillOpacity=".18"
              stroke="none"
            />
          ))}
          <circle cx="53" cy="98" r="3" />
          <path d="m266 132 3 7 7 3-7 3-3 7-3-7-7-3 7-3z" />
        </g>
      )}
      {scene && <PetRoomDetails room={room} />}
      <ellipse
        className="pet-ground-shadow"
        cx="160"
        cy="248"
        rx="84"
        ry="16"
        fill={grad("shadow")}
      />
      {level >= 9 && (
        <g
          className="pet-premiere-halo"
          fill="none"
          stroke="var(--pet-second, #f0c674)"
          strokeOpacity=".5"
        >
          <ellipse
            cx="160"
            cy="129"
            rx={level >= 11 ? 110 : 98}
            ry="96"
            strokeDasharray="2 12"
          />
          <path
            d="m63 77 3 7 8 3-8 3-3 8-3-8-8-3 8-3zm194-19 3 8 8 3-8 3-3 8-3-8-8-3 8-3z"
            fill="var(--pet-second, #f0c674)"
            stroke="none"
          />
        </g>
      )}
      <g className="pet-float">
        {level === 12 && branch === "director" && (
          <g
            className="pet-director-chair"
            fill="#252032"
            stroke="var(--pet-second, #f0c674)"
            strokeWidth="3"
          >
            <path d="M97 166v78m126-78v78m-119-10 111-36m-111 0 111 36" />
            <rect x="94" y="151" width="132" height="35" rx="6" />
            <path d="M105 172h110" strokeOpacity=".4" />
          </g>
        )}
        {monster && (
          <path
            className="pet-tail"
            d={
              level >= 11
                ? "M204 214c39 25 67-4 55-29-3 21-20 20-25 9 0 19-15 16-27 7"
                : "M202 215q40 23 45-12-15 15-31-3"
            }
            fill="var(--pet-accent, #b79aff)"
            stroke="#fff0c4"
            strokeWidth="2"
          />
        )}
        {level >= 7 && (
          <g>
            <path
              className="pet-cape"
              d="M123 162q-24 22-37 66 74 25 147 0-18-45-38-66z"
              fill="var(--pet-coat, #554279)"
              stroke="var(--pet-accent, #b79aff)"
              strokeWidth="2"
            />
            <path
              className="pet-cape-fold"
              d="m122 179-18 43m89-43 22 44"
              fill="none"
              stroke="#ffffff"
              strokeOpacity=".13"
              strokeWidth="5"
            />
          </g>
        )}
        {level >= 3 && (
          <g
            fill={grad("kernel")}
            stroke="#d59c5c"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <g className="pet-arm pet-arm-left">
              <path d="M115 178q-21-5-28 13" strokeWidth="10" fill="none" />
              <ellipse cx="86" cy="191" rx="9" ry="7" />
              <path d="m82 186 1 6m5-7-1 6" strokeWidth="1.5" />
            </g>
            <g className="pet-arm pet-arm-right">
              <path d="M207 178q15 5 24-8" strokeWidth="10" fill="none" />
              <ellipse cx="233" cy="168" rx="9" ry="7" />
              <path d="m229 163 1 6m5-7-1 6" strokeWidth="1.5" />
            </g>
            <path d="m140 218-4 19m46-19 4 19" strokeWidth="9" />
            {level >= 6 ? (
              <g fill="var(--pet-coat, #554279)">
                <path d="M125 234h20l2 12h-27q-3-8 5-12zm51 0h20q8 4 5 12h-27z" />
                <path
                  d="m126 240 11-1m45 0 11 1"
                  stroke="#e9dbff"
                  strokeWidth="2"
                />
              </g>
            ) : (
              <g>
                <ellipse cx="133" cy="240" rx="12" ry="5" />
                <ellipse cx="189" cy="240" rx="12" ry="5" />
              </g>
            )}
          </g>
        )}
        {level >= 5 && (
          <g>
            <path
              d="M111 164h98l-13 63q-35 17-72 0z"
              fill={grad("bucket")}
              stroke="#f0e4ff"
              strokeOpacity=".5"
              strokeWidth="2"
            />
            <path
              d="m138 171 4 57m25-57-1 60m28-60-7 57"
              stroke="#f7f1ff"
              strokeOpacity=".28"
              strokeWidth="9"
            />
            <path
              d="M118 172q42 14 84 0m-74 48q30 9 62 0"
              stroke="#fff"
              strokeOpacity=".24"
              strokeWidth="2"
              fill="none"
            />
            <rect
              x="137"
              y="187"
              width="46"
              height="25"
              rx="9"
              fill="#231e32"
            />
            {level >= 6 ? (
              <path
                d="m160 190 3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z"
                fill="#f6d58d"
              />
            ) : (
              <path d="m155 192 11 7-11 7z" fill="#f6d58d" />
            )}
          </g>
        )}
        {level >= 8 && (
          <g transform="translate(204 203) rotate(-12)">
            <path
              d="m-20-26 17 36"
              fill="none"
              stroke="#ddba79"
              strokeWidth="4"
            />
            <rect
              x="-2"
              y="-10"
              width="23"
              height="29"
              rx="5"
              fill="#332d46"
              stroke="#d6b8f7"
            />
            <circle cx="9" cy="1" r="7" fill="#c8bae0" />
            <g fill="#332d46">
              <circle cx="9" cy="-3" r="2" />
              <circle cx="5" cy="2" r="2" />
              <circle cx="13" cy="2" r="2" />
            </g>
          </g>
        )}
        {monster && (
          <g fill={grad("kernel")} stroke="#f9dfaa" strokeWidth="2">
            <path d="m109 86-12-31 31 20m64 0 27-24-6 39" />
            {level >= 11 && (
              <path d="m97 126-19 10 18 9-16 14 19 3m127-36 18 10-17 9 14 14-17 4" />
            )}
          </g>
        )}
        {puffy ? (
          <path
            className="pet-body"
            d={puff}
            fill={grad("kernel")}
            stroke="#fbe9c7"
            strokeWidth="2.5"
          />
        ) : (
          <g>
            <path
              className="pet-body"
              d="M115 165c-9-35 9-83 43-87 36-4 61 39 49 81-8 31-30 55-50 52-22-2-35-23-42-46z"
              fill={grad("kernel")}
              stroke="#f9dfaa"
              strokeWidth="2.5"
            />
            <path
              d="M159 87q-25 62-5 114"
              stroke="#d49b50"
              strokeWidth="5"
              fill="none"
              opacity=".45"
            />
            <path
              d="M125 151q-4-38 21-52"
              fill="none"
              stroke="#fff9dc"
              strokeWidth="5"
              strokeLinecap="round"
              strokeOpacity=".65"
            />
            {level === 2 && (
              <g className="pet-tuft">
                <path
                  d="m139 85-7-21 15 9 12-21 12 19 13-9-7 23"
                  fill="#fff3d2"
                  stroke="#edc98a"
                  strokeWidth="2"
                />
                <path
                  d="m124 174 14-5 9 12 12-6 13 11 17-13 11 3"
                  fill="none"
                  stroke="#ad793f"
                  strokeWidth="2"
                  strokeOpacity=".4"
                />
              </g>
            )}
          </g>
        )}
        {level >= 4 && (
          <g
            className="pet-tuft"
            fill="none"
            stroke="#dca76a"
            strokeWidth="2"
            strokeLinecap="round"
            opacity=".55"
          >
            <path d="M114 92q8-19 20-10m17-13q13-12 23 0m24 15q14-7 19 9M102 119q8-11 14-4m96 12q12-5 15 3" />
            <path
              d="M149 63q-10-18 5-21 17 0 5 12"
              stroke="#fff4d5"
              strokeWidth="5"
            />
          </g>
        )}
        <path
          d="M112 107q-5-18 10-21m-3 70 9 6m71-68q13-6 19 6"
          stroke="#fffaf0"
          strokeOpacity=".6"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        {level >= 4 && (
          <g className="pet-kernel-texture" fill="none" strokeLinecap="round">
            <path
              d="M107 104q-8 17 4 21m13-49q-9 13 2 19m16-23q17-16 29-3m20 12q20-8 25 10M104 145q0 15 13 18m95-22q9 9-2 19m-76 9q17 13 28 2m18 4q15 7 24-3"
              stroke="var(--pet-fur-dark, #bd884d)"
              strokeOpacity=".3"
              strokeWidth="3"
            />
            <path
              d="M101 105q-4 9 1 14m24-44q-5 6-1 12m20-18q10-7 18-3m35 15q12-2 14 6M113 157l4 3m72 10 9-2"
              stroke="var(--pet-fur-light, #fff9df)"
              strokeOpacity=".8"
              strokeWidth="3"
            />
            {[
              [108, 133],
              [127, 96],
              [192, 98],
              [214, 115],
              [138, 163],
              [178, 172],
            ].map(([x, y], i) => (
              <g
                key={i}
                stroke="var(--pet-fur-dark, #bc884d)"
                strokeOpacity=".28"
                strokeWidth="1"
              >
                <path d={`m${x} ${y} 2 1m2 3 1 0`} />
              </g>
            ))}
          </g>
        )}
        {chosenFlavor && <PetFlavorDetails flavor={chosenFlavor.id} />}
        <g
          className="pet-brows"
          fill="none"
          stroke="#9b6c42"
          strokeWidth="2.3"
          strokeLinecap="round"
        >
          <path d="M130 111q9-6 17-2m25 0q9-4 17 2" />
        </g>
        <g className="pet-eyes" fill="#292239">
          {asleep || delighted ? (
            <g
              fill="none"
              stroke="#49323a"
              strokeWidth="3"
              strokeLinecap="round"
            >
              <path
                d={
                  asleep
                    ? "M132 129q8 7 15 0m26 0q8 7 15 0"
                    : "M132 130q8-12 15 0m26 0q8-12 15 0"
                }
              />
            </g>
          ) : (
            <g className="pet-gaze">
              <ellipse cx="139" cy="128" rx="6.5" ry="9.5" />
              {reaction === "wave" ? (
                <path
                  d="M174 129q8-7 15 0"
                  fill="none"
                  stroke="#49323a"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              ) : (
                <ellipse cx="181" cy="128" rx="6.5" ry="9.5" />
              )}
              <g fill="#fff">
                <circle cx="141" cy="125" r="2.4" />
                {reaction !== "wave" && <circle cx="183" cy="125" r="2.4" />}
                <circle cx="137" cy="132" r="1" />
                {reaction !== "wave" && <circle cx="179" cy="132" r="1" />}
              </g>
            </g>
          )}
        </g>
        <g
          className="pet-blush"
          fill="#eb9291"
          opacity={delighted ? ".75" : ".4"}
        >
          <ellipse cx="121" cy="145" rx="11" ry="6" />
          <ellipse cx="199" cy="145" rx="11" ry="6" />
        </g>
        <path
          d="m157 140 3 2 3-2"
          stroke="#ab7b51"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />
        {asleep ? (
          <ellipse cx="160" cy="153" rx="4" ry="5" fill="#694439" />
        ) : reaction === "snack" ? (
          <path
            className="pet-chew"
            d="M152 152q8 10 16 0"
            fill="none"
            stroke="#63482e"
            strokeWidth="3"
            strokeLinecap="round"
          />
        ) : (
          <g>
            <path
              d={
                monster || delighted
                  ? "M147 149q13 24 27 0z"
                  : "M149 151q12 12 24-1"
              }
              fill={monster || delighted ? "#713d4b" : "none"}
              stroke="#63482e"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {monster && (
              <path d="m153 151 4 7 4-7m5 0 4 7 3-7" fill="#fff7dd" />
            )}
            {delighted && (
              <ellipse cx="160" cy="160" rx="7" ry="3" fill="#e995a4" />
            )}
          </g>
        )}
        {branch === "director" && level >= 10 && (
          <g className="pet-director-badge" transform="translate(107 166)">
            <circle r={level >= 11 ? 11 : 8} fill="#f4cf80" stroke="#fff1bd" />
            <path d="m-3-4 7 4-7 4z" fill="#654d69" />
            {level >= 11 && (
              <path d="m-7 8-5 15 11-5 10 5-3-15" fill="#d18b75" />
            )}
          </g>
        )}
        {accessory === "bowtie" && (
          <g fill="#ee7da8" stroke="#ffe2ef" strokeWidth="1.5">
            <path d="m156 175-18-9v22l18-7m8-6 18-9v22l-18-7" />
            <circle cx="160" cy="178" r="6" />
            <path
              d="m143 173 9 5-9 4m34-9-9 5 9 4"
              fill="none"
              strokeOpacity=".4"
            />
          </g>
        )}
        {accessory === "scarf" && (
          <g
            className="pet-scarf"
            fill="#d66f80"
            stroke="#ffe1b9"
            strokeWidth="1.5"
          >
            <path d="M126 163q34 13 68 0l-4 16q-32 10-61-1z" />
            <path d="m171 176 18-1 8 37-15-2z" />
            <path d="m183 199 10-2m-9 8 11-2" strokeWidth="3" />
          </g>
        )}
        {accessory === "glasses" && (
          <g stroke="#292239" strokeWidth="4">
            <rect
              x="123"
              y="117"
              width="31"
              height="24"
              rx="7"
              fill="#61cbe2"
              fillOpacity=".75"
            />
            <rect
              x="168"
              y="117"
              width="31"
              height="24"
              rx="7"
              fill="#ef739f"
              fillOpacity=".75"
            />
            <path d="M154 126h14" />
            <path
              d="m129 121 11 0m34 0 11 0"
              stroke="#fff"
              strokeOpacity=".5"
              strokeWidth="2"
            />
          </g>
        )}
        {accessory === "headphones" && (
          <g fill="#41364f" stroke="#cfb1f0" strokeWidth="2">
            <path
              d="M103 124V99q5-55 57-55t57 55v25"
              fill="none"
              strokeWidth="9"
            />
            <rect x="94" y="109" width="21" height="38" rx="9" />
            <rect x="207" y="109" width="21" height="38" rx="9" />
            <path
              d="M101 118v19m113-19v19"
              stroke="var(--pet-accent, #b79aff)"
              strokeWidth="4"
            />
          </g>
        )}
        {(accessory === "cap" ||
          (level === 12 && branch === "director" && accessory === "none")) && (
          <g>
            <ellipse cx="162" cy="62" rx="47" ry="20" fill="#31283b" />
            <path d="M118 67q45 17 88-1" stroke="#b79aff" strokeWidth="7" />
            <path d="m168 45 4-8" stroke="#31283b" strokeWidth="6" />
            <path
              d="M138 51q10-8 24-7"
              stroke="#fff"
              strokeOpacity=".12"
              strokeWidth="3"
              fill="none"
            />
          </g>
        )}
        {accessory === "crown" && (
          <g>
            <path
              d="m126 66-6-30 22 12 18-24 17 24 23-13-7 31z"
              fill="#f0c674"
              stroke="#fff0b9"
              strokeWidth="2"
            />
            <g fill="#e991a5">
              <circle cx="140" cy="56" r="3" />
              <circle cx="160" cy="51" r="4" />
              <circle cx="180" cy="56" r="3" />
            </g>
          </g>
        )}
        {accessory === "flower" && (
          <g transform="translate(215 88)">
            <path
              d="M0 0q15 5 15 20"
              fill="none"
              stroke="#75b786"
              strokeWidth="4"
            />
            <path d="m10 12 14-7-5 14z" fill="#75b786" />
            {[0, 72, 144, 216, 288].map((angle) => (
              <ellipse
                key={angle}
                cx="0"
                cy="-10"
                rx="6"
                ry="10"
                fill="#f3a8c4"
                stroke="#ffe2ee"
                transform={`rotate(${angle})`}
              />
            ))}
            <circle r="6" fill="#f9df87" />
          </g>
        )}
        {accessory === "wizard" && (
          <g fill="#5d5091" stroke="#d0b9f3" strokeWidth="2">
            <path d="m119 69 30-53 34 49z" />
            <ellipse cx="159" cy="68" rx="54" ry="10" />
            <path
              d="m147 37 2 5 6 1-4 4 1 5-5-3-5 2 1-5-4-4 6-1z"
              fill="#f9d98e"
              stroke="none"
            />
          </g>
        )}
        {accessory === "detective" && (
          <g fill="#a77f5d" stroke="#f0cd9e" strokeWidth="2">
            <path d="m128 65 5-30 23 7 21-6 16 28z" />
            <ellipse cx="161" cy="67" rx="55" ry="9" />
            <path d="M132 56h58" stroke="#4e3f39" strokeWidth="9" />
          </g>
        )}
        {accessory === "astronaut" && (
          <g>
            <ellipse
              cx="160"
              cy="119"
              rx="87"
              ry="94"
              fill={grad("glass")}
              stroke="#e5edf8"
              strokeWidth="4"
            />
            <path
              d="M105 67q15-23 45-26"
              fill="none"
              stroke="white"
              strokeWidth="6"
              strokeOpacity=".6"
              strokeLinecap="round"
            />
            <path
              d="M111 186q49 29 98 0v14q-49 28-98 0z"
              fill="#c6cddd"
              stroke="#f6f5ff"
              strokeWidth="2"
            />
            <circle cx="160" cy="204" r="4" fill="#7be5bf" />
          </g>
        )}
        {level === 12 && branch === "director" && (
          <g transform="translate(219 173) rotate(-14)">
            <rect
              width="40"
              height="32"
              rx="4"
              fill="#211d2b"
              stroke="#dcc9ff"
            />
            <path
              d="M0 8h40m-34-8 7 8m5-8 7 8m5-8 7 8"
              stroke="#dcc9ff"
              strokeWidth="3"
            />
            <path d="M7 17h26m-26 6h17" stroke="#dcc9ff" strokeOpacity=".4" />
          </g>
        )}
        {reaction !== "idle" && (
          <g
            className="pet-reaction-marks"
            fill="var(--pet-second, #f0c674)"
            strokeLinecap="round"
          >
            {reaction === "love" ? (
              <g fill="#f4a4ba">
                <path d="M70 91c-17-10-8-24 0-15 10-9 18 5 0 15zm178 57c-18-12-8-24 0-15 10-9 18 5 0 15z" />
                <path d="M223 46c-14-9-7-20 0-13 8-7 15 5 0 13z" />
              </g>
            ) : asleep ? (
              <g fill="#d8d2f5" fontFamily="monospace" fontWeight="bold">
                <text x="220" y="80" fontSize="19">
                  Z
                </text>
                <text x="243" y="59" fontSize="14">
                  z
                </text>
              </g>
            ) : reaction === "snack" ? (
              <g fill="#f7d68b">
                <circle cx="145" cy="166" r="3" />
                <circle cx="178" cy="170" r="2" />
                <path d="m239 86 9-4 3 9-9 3z" />
              </g>
            ) : (
              <g
                fill="none"
                stroke="var(--pet-second, #f0c674)"
                strokeWidth="3"
              >
                <path d="m73 76-9-11m188 39 12-5m-28-39 6-13" />
                <path d="m74 131 3 7 7 3-7 3-3 7-3-7-7-3 7-3z" />
              </g>
            )}
          </g>
        )}
      </g>
      <path
        d="M55 259h210"
        stroke="var(--pet-accent, #b79aff)"
        strokeOpacity=".25"
        strokeLinecap="round"
      />
    </svg>
  );
}
