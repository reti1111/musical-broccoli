export type BotDeviceProfile = { hardwareConcurrency?: number; deviceMemory?: number };
export type BotEngineBudget = { depth:number; moveTimeMs:number; timeoutMs:number; constrained:boolean; veryConstrained:boolean };
export function getBotEngineBudget(profile: { depth?: number }, device?: BotDeviceProfile): BotEngineBudget;
