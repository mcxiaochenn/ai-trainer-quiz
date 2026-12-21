import rawBank from '../data/questions.json';
import type { Question, QuestionBankDataset } from './types';

export const BANK = rawBank as unknown as QuestionBankDataset;
export const QUESTIONS: Question[] = BANK.questions;
export const OFFICIAL_EXAM_IDS: string[] = BANK.officialExamIds;
export const QUESTION_BY_ID: Record<string, Question> = Object.fromEntries(
  QUESTIONS.map((q) => [q.id, q]),
);
