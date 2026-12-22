import worksJson from '../content/works.json';
import achievementsJson from '../content/achievements.json';
import resumeJson from '../content/resume.json';
import assetsJson from '../content/assets.json';
import type { AchievementsData, AssetsData, ResumeData, WorksData } from '../types';

export const worksData = worksJson as unknown as WorksData;
export const achievementsData = achievementsJson as unknown as AchievementsData;
export const resumeData = resumeJson as unknown as ResumeData;
export const assetsData = assetsJson as unknown as AssetsData;
