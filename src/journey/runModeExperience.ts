import type { SmartSpeedProfile } from './runSpeed';

export interface RunMusicTrack {
  file: string;
  cues: readonly { at: number; line: string }[];
}

interface RunModeExperience {
  track?: RunMusicTrack;
  smartSpeed?: { profile: SmartSpeedProfile; description: string };
}

const weekendTrack: RunMusicTrack = { file: 'review-weekend.wav', cues: [{ at: 0, line: '周末慢跑' }] };
const deskBreakTrack: RunMusicTrack = { file: 'review-desk-break.wav', cues: [{ at: 0, line: '轻松起步' }] };
const inclineTrack: RunMusicTrack = { file: 'review-incline.wav', cues: [{ at: 0, line: '坡度训练' }] };

const modeExperiences = new Map<string, RunModeExperience>([
  ['tag:purpose:改善久坐状态', {
    track: deskBreakTrack,
    smartSpeed: { profile: 'desk-break', description: '轻松起步，逐渐提速' },
  }],
  ['tag:lifestyle:周末居家', {
    track: weekendTrack,
    smartSpeed: { profile: 'weekend-home', description: '匀速慢跑，平缓收尾' },
  }],
  ['tag:training:坡度训练', {
    track: inclineTrack,
    smartSpeed: { profile: 'incline', description: '分段提速与回落' },
  }],
]);

export const defaultRunExperience: RunModeExperience = { track: weekendTrack };

export function getRunModeExperience(modeId?: string): RunModeExperience {
  return (modeId ? modeExperiences.get(modeId) : undefined) ?? defaultRunExperience;
}
