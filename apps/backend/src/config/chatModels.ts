export const chatModels = {
  "gemini-3-flash-preview": {
    label: "Gemini 3 Flash"
  },
  "gemini-3-pro-preview": {
    label: "Gemini 3 Pro"
  }
} as const;

export type ChatModelId = keyof typeof chatModels;

export function isChatModelId(value: string): value is ChatModelId {
  return value in chatModels;
}
