import React from "react";
import { Mic, X } from "lucide-react";

export interface SimulatedUtteranceOption {
  label: string;
  transcript: string;
  note: string;
}

interface VoiceSimulatorDrawerProps {
  open: boolean;
  disabled: boolean;
  onClose: () => void;
  onSimulateSpeech: (transcript: string) => void;
}

const SCENARIO_GROUPS: Array<{
  title: string;
  items: SimulatedUtteranceOption[];
}> = [
  {
    title: "1. Cross-Chat Memory & History Queries",
    items: [
      {
        label: `"Ramesh ne pichli baar kitna diya tha?"`,
        transcript: "Ramesh ne pichli baar kitna diya tha?",
        note: "Recalls Ramesh's last payment (₹200 yesterday) across all chats",
      },
      {
        label: `"Is hafte kisne paisa diya?"`,
        transcript: "Is hafte kisne paisa diya?",
        note: "Lists weekly payments received across the global ledger",
      },
      {
        label: `"Kal maine kya likha tha?"`,
        transcript: "Kal maine kya likha tha?",
        note: "Summarizes yesterday's recorded udhaar and jama entries",
      },
      {
        label: `"रमेश का कितना बाकी है?"`,
        transcript: "रमेश का कितना बाकी है?",
        note: "Tests Devanagari-to-Roman alias matching directly",
      },
    ],
  },
  {
    title: "2. Strong Name Matching, Phonetics & Alias Learning",
    items: [
      {
        label: `"Verma ji ko 300 udhaar"`,
        transcript: "Verma ji ko 300 udhaar",
        note: "Matches Rajesh Verma & Sunil Verma → asks 'Rajesh ya Sunil?' once",
      },
      {
        label: `"Rajesh"`,
        transcript: "Rajesh",
        note: "Resolves Verma ji → saves 'verma ji' alias permanently in IndexedDB",
      },
      {
        label: `"Winod ko 150 udhaar"`,
        transcript: "Winod ko 150 udhaar",
        note: "Phonetic v/w matching resolves 'Winod' → Vinod Gupta automatically",
      },
      {
        label: `"Santi aunty ka kitna baaki hai?"`,
        transcript: "Santi aunty ka kitna baaki hai?",
        note: "Strips 'aunty' + phonetic sh/s matches 'Santi' → Shanti Devi",
      },
      {
        label: `"Hey, mera naam Kanishk hai, Sharma ji ke 450 udhaar jama kar do"`,
        transcript: "Hey, mera naam Kanishk hai, Sharma ji ke 450 udhaar jama kar do",
        note: "Remembers Kanishk ji + matches seeded 'Sharma ji' alias → Ramesh Sharma",
      },
    ],
  },
  {
    title: "3. Quick Mode (≤₹500 Instant) & Confirmation (>₹500 / >₹2,000)",
    items: [
      {
        label: `"Ramesh Sharma ko do kilo cheeni aur ek tel packet, 250 udhaar"`,
        transcript: "Ramesh Sharma ko do kilo cheeni aur ek tel packet, 250 udhaar",
        note: "≤₹500 saves instantly in Quick Mode ('Likh liya. Galat ho toh undo boliye.')",
      },
      {
        label: `"Geeta bahen ko dhai sau udhaar"`,
        transcript: "Geeta bahen ko dhai sau udhaar",
        note: "Matches alias 'Geeta bahen' + Indian word 'dhai sau' (₹250)",
      },
      {
        label: `"Suresh bhai ko 750 ka samaan udhaar"`,
        transcript: "Suresh bhai ko 750 ka samaan udhaar",
        note: ">₹500 shows Confirmation Card with Tick/Cross",
      },
      {
        label: `"Haan, sahi hai"`,
        transcript: "Haan, sahi hai",
        note: "Confirms pending entry or reset prompt (or tap Tick ✓ button)",
      },
      {
        label: `"Mohan Lal ko 2450 ka rashan udhaar"`,
        transcript: "Mohan Lal ko 2450 ka rashan udhaar",
        note: ">₹2,000 read back in full Indian words before saving",
      },
    ],
  },
  {
    title: "4. Reminders, Undo, New Customer & Reset",
    items: [
      {
        label: `"Aaj kis kis ka baaki hai?"`,
        transcript: "Aaj kis kis ka baaki hai?",
        note: "Speaks top 5 pending customers",
      },
      {
        label: `"Ramesh ko yaad dilao"`,
        transcript: "Ramesh ko yaad dilao",
        note: "Shows polite WhatsApp reminder card with Copy button",
      },
      {
        label: `"Pichli entry hatao"`,
        transcript: "Pichli entry hatao",
        note: "Voids last saved entry in IndexedDB (5-entry undo stack)",
      },
      {
        label: `"Vikram ko 180 ka udhaar"`,
        transcript: "Vikram ko 180 ka udhaar",
        note: "Unknown customer prompt: 'Naya customer hai? Naam save kar loon?'",
      },
      {
        label: `"Khata reset karo"`,
        transcript: "Khata reset karo",
        note: "Asks spoken or tapped confirmation before resetting Dexie database",
      },
    ],
  },
];

export const VoiceSimulatorDrawer: React.FC<VoiceSimulatorDrawerProps> = ({
  open,
  disabled,
  onClose,
  onSimulateSpeech,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Test Voice Scenarios"
    >
      <div className="w-full max-w-md bg-white h-full border-l border-[#E4E2DC] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E4E2DC] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-[#17191C]">
              Voice Simulator
            </h2>
            <p className="text-xs text-[#5A606A] mt-0.5">
              Tap any phrase to test BahiBol without speaking into a microphone
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice simulator"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#4B525C] hover:bg-[#F3F1EC] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {SCENARIO_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-xs font-semibold text-[#5A606A]">{group.title}</h3>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSimulateSpeech(item.transcript)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[#E4E2DC] hover:border-[#0F6B4E] hover:bg-[#F8FBF9] disabled:opacity-50 transition-colors flex items-start gap-2.5 min-h-[44px]"
                  >
                    <Mic className="w-4 h-4 text-[#0F6B4E] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#17191C] leading-snug">
                        {item.label}
                      </p>
                      <p className="text-xs text-[#5A606A] mt-0.5">{item.note}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
