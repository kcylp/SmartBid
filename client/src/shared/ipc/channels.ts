import channels from '../../../shared/ipc-channels.json';

export const IPC_CHANNELS = channels;
export type IpcChannelKey = keyof typeof IPC_CHANNELS;
export type IpcChannelName = (typeof IPC_CHANNELS)[IpcChannelKey];
