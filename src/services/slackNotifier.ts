import { WebClient } from '@slack/web-api';

const updateChannelId = process.env.MOLTBOT_UPDATE_CHANNEL_ID!;

export async function sendStatusUpdate(
  client: WebClient,
  message: string,
): Promise<void> {
  try {
    await client.chat.postMessage({
      channel: updateChannelId,
      text: message,
      mrkdwn: true,
    });
  } catch (error) {
    console.error('Failed to send status update to Slack:', error);
  }
}
