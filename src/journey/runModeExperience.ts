import type { SmartSpeedProfile } from './runSpeed';

export interface RunMusicTrack {
  file: string;
  cues: readonly { at: number; line: string }[];
}

interface RunModeExperience {
  track?: RunMusicTrack;
  smartSpeed?: { profile: SmartSpeedProfile; description: string };
}

const weekendTrack: RunMusicTrack = { file: 'review-weekend.wav', cues: [{ at: 0, line: 'Weekend Run' }] };
const deskBreakTrack: RunMusicTrack = { file: 'review-desk-break.wav', cues: [{ at: 0, line: 'Easy Start' }] };
const inclineTrack: RunMusicTrack = { file: 'review-incline.wav', cues: [{ at: 0, line: 'Hill Training' }] };

const modeExperiences = new Map<string, RunModeExperience>([
  ['tag:purpose:改善久坐状态', {
    track: deskBreakTrack,
    smartSpeed: { profile: 'desk-break', description: 'Start easy and build speed gradually.' },
  }],
  ['tag:lifestyle:周末居家', {
    track: weekendTrack,
    smartSpeed: { profile: 'weekend-home', description: 'Settle into a steady jog and finish with a cooldown.' },
  }],
  ['tag:training:坡度训练', {
    track: inclineTrack,
    smartSpeed: { profile: 'incline', description: 'Alternate faster stretches with recovery.' },
  }],
]);

export const defaultRunExperience: RunModeExperience = { track: weekendTrack };

export function getRunModeExperience(modeId?: string): RunModeExperience {
  return (modeId ? modeExperiences.get(modeId) : undefined) ?? defaultRunExperience;
}
