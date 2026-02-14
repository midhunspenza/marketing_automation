import dotenv from 'dotenv';
dotenv.config();

import { App, LogLevel } from '@slack/bolt';
import { handleMessage } from './handlers/messageHandler';

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  appToken: process.env.SLACK_APP_TOKEN,
  socketMode: true,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  logLevel: LogLevel.DEBUG, // Show all Slack connection logs
});

// Global error handler - catch any unhandled errors
app.error(async (error) => {
  console.error('[APP ERROR]', error);
});

// Listen for all messages in channels the bot is invited to
app.message(async ({ message, client }) => {
  const event = message as {
    text?: string;
    channel?: string;
    bot_id?: string;
    subtype?: string;
  };
  console.log(`\n=== MESSAGE RECEIVED ===`);
  console.log(`Channel: ${event.channel} | Target: ${process.env.MOLTBOT_CHANNEL_ID}`);
  console.log(`Match: ${event.channel === process.env.MOLTBOT_CHANNEL_ID}`);
  console.log(`Bot: ${event.bot_id || 'no'} | Subtype: ${event.subtype || 'none'}`);
  console.log(`Text: ${event.text?.substring(0, 200)}`);
  console.log(`========================\n`);
  await handleMessage(client, event);
});

(async () => {
  // Verify env vars
  console.log('\n--- ENV CHECK ---');
  console.log('SLACK_BOT_TOKEN:', process.env.SLACK_BOT_TOKEN ? `${process.env.SLACK_BOT_TOKEN.substring(0, 10)}...OK` : 'MISSING!');
  console.log('SLACK_APP_TOKEN:', process.env.SLACK_APP_TOKEN ? `${process.env.SLACK_APP_TOKEN.substring(0, 10)}...OK` : 'MISSING!');
  console.log('SIGNING_SECRET:', process.env.SLACK_SIGNING_SECRET ? 'OK' : 'MISSING!');
  console.log('CHANNEL_ID:', `"${process.env.MOLTBOT_CHANNEL_ID}"`);
  console.log('UPDATE_CHANNEL_ID:', `"${process.env.MOLTBOT_UPDATE_CHANNEL_ID}"`);
  console.log('-----------------\n');

  try {
    await app.start();
    console.log('MoltBot started! Socket Mode connected.');

    // Test: verify the bot token works by calling auth.test
    const authResult = await app.client.auth.test({
      token: process.env.SLACK_BOT_TOKEN,
    });
    console.log(`Bot authenticated as: @${authResult.user} (team: ${authResult.team})`);

    // Test: check if bot can access the target channel
    try {
      const channelInfo = await app.client.conversations.info({
        token: process.env.SLACK_BOT_TOKEN,
        channel: process.env.MOLTBOT_CHANNEL_ID!,
      });
      const ch = channelInfo.channel as any;
      console.log(`Target channel: #${ch?.name} (is_member: ${ch?.is_member})`);
      if (!ch?.is_member) {
        console.log('WARNING: Bot is NOT a member of the target channel! Invite it with /invite @botname');
      }
    } catch (chErr: any) {
      console.error(`ERROR accessing channel ${process.env.MOLTBOT_CHANNEL_ID}: ${chErr.message}`);
      console.log('Check if the MOLTBOT_CHANNEL_ID is correct.');
    }

    console.log('\nListening for messages... Send a message in the target channel to test.');
  } catch (error) {
    console.error('FAILED TO START:', error);
    process.exit(1);
  }
})();
