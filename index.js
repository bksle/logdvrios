require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Events, EmbedBuilder, AuditLogEvent } = require('discord.js');

const token = process.env.BOT_TOKEN;
const autoRoleId = process.env.AUTO_ROLE_ID;

// each log type has its own channel
const logChannels = {
  ban: process.env.BAN_LOG_CHANNEL_ID,
  kick: process.env.KICK_LOG_CHANNEL_ID,
  timeout: process.env.TIMEOUT_LOG_CHANNEL_ID,
  channel: process.env.CHANNEL_LOG_CHANNEL_ID,
  role: process.env.ROLE_LOG_CHANNEL_ID,
  message: process.env.MESSAGE_LOG_CHANNEL_ID,
  nickname: process.env.NICKNAME_LOG_CHANNEL_ID,
  member: process.env.MEMBER_LOG_CHANNEL_ID, // voice mute/deafen goes here
};

if (!token || !autoRoleId) {
  console.log('Missing BOT_TOKEN or AUTO_ROLE_ID in .env, check your setup');
  process.exit(1);
}

for (const type in logChannels) {
  if (!logChannels[type]) {
    console.log(`No channel set for "${type}" logs, skipping that one`);
  }
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
});

const colors = {
  green: 0x57f287,
  yellow: 0xfee75c,
  red: 0xed4245,
  darkred: 0x992d22,
  blue: 0x5865f2,
};

async function log(guild, type, title, desc, color, fields) {
  const channelId = logChannels[type];
  if (!channelId) return;

  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (!channel) return;

  const embed = new EmbedBuilder().setTitle(title).setColor(color || colors.blue).setTimestamp();
  if (desc) embed.setDescription(desc);
  if (fields) embed.addFields(fields);

  channel.send({ embeds: [embed] }).catch((err) => console.log(`Couldn't send ${type} log:`, err.message));
}

client.once(Events.ClientReady, () => {
  console.log(`Logged in as ${client.user.tag}`);
});

// new member joins -> give them the role
client.on(Events.GuildMemberAdd, async (member) => {
  const role = member.guild.roles.cache.get(autoRoleId);
  if (!role) {
    console.log(`Auto role ${autoRoleId} not found in this server`);
    return;
  }
  try {
    await member.roles.add(role);
  } catch (err) {
    console.log('Could not give the role:', err.message);
  }
});

// figure out if someone left on their own or got kicked
client.on(Events.GuildMemberRemove, async (member) => {
  const logs = await member.guild.fetchAuditLogs({ type: AuditLogEvent.MemberKick, limit: 1 }).catch(() => null);
  const entry = logs?.entries.first();
  const wasKicked = entry && entry.target?.id === member.id && Date.now() - entry.createdTimestamp < 5000;

  if (wasKicked) {
    log(member.guild, 'kick', 'Member Kicked', `${member.user.tag} (${member.id})`, colors.red, [
      { name: 'By', value: entry.executor?.tag || 'Unknown' },
      { name: 'Reason', value: entry.reason || 'No reason given' },
    ]);
  }
});

client.on(Events.GuildBanAdd, async (ban) => {
  const logs = await ban.guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanAdd, limit: 1 }).catch(() => null);
  const entry = logs?.entries.first();

  log(ban.guild, 'ban', 'Member Banned', `${ban.user.tag} (${ban.user.id})`, colors.darkred, entry ? [
    { name: 'By', value: entry.executor?.tag || 'Unknown' },
    { name: 'Reason', value: entry.reason || 'No reason given' },
  ] : []);
});

client.on(Events.GuildBanRemove, (ban) => {
  log(ban.guild, 'ban', 'Member Unbanned', `${ban.user.tag} (${ban.user.id})`, colors.green);
});

client.on(Events.GuildMemberUpdate, (oldMember, newMember) => {
  // timeout
  const oldTimeout = oldMember.communicationDisabledUntilTimestamp;
  const newTimeout = newMember.communicationDisabledUntilTimestamp;

  if (oldTimeout !== newTimeout) {
    if (newTimeout && newTimeout > Date.now()) {
      log(newMember.guild, 'timeout', 'Timeout Applied', `${newMember.user.tag} (${newMember.id})`, colors.red, [
        { name: 'Expires', value: `<t:${Math.floor(newTimeout / 1000)}:R>` },
      ]);
    } else if (!newTimeout && oldTimeout) {
      log(newMember.guild, 'timeout', 'Timeout Removed', `${newMember.user.tag} (${newMember.id})`, colors.green);
    }
  }

  // nickname
  if (oldMember.nickname !== newMember.nickname) {
    log(newMember.guild, 'nickname', 'Nickname Changed', `${newMember.user.tag} (${newMember.id})`, colors.yellow, [
      { name: 'Before', value: oldMember.nickname || 'none', inline: true },
      { name: 'After', value: newMember.nickname || 'none', inline: true },
    ]);
  }

  // roles
  const added = newMember.roles.cache.filter((r) => !oldMember.roles.cache.has(r.id));
  const removed = oldMember.roles.cache.filter((r) => !newMember.roles.cache.has(r.id));

  if (added.size > 0) {
    log(newMember.guild, 'role', 'Role Added', `${newMember.user.tag} (${newMember.id})`, colors.green, [
      { name: 'Role', value: added.map((r) => r.name).join(', ') },
    ]);
  }
  if (removed.size > 0) {
    log(newMember.guild, 'role', 'Role Removed', `${newMember.user.tag} (${newMember.id})`, colors.red, [
      { name: 'Role', value: removed.map((r) => r.name).join(', ') },
    ]);
  }
});

// server mute / deafen (not self mute, only when a mod does it)
client.on(Events.VoiceStateUpdate, (oldState, newState) => {
  const member = newState.member;
  if (!member) return;

  if (oldState.serverMute !== newState.serverMute) {
    log(
      newState.guild,
      'member',
      newState.serverMute ? 'Server Mute Applied' : 'Server Mute Removed',
      `${member.user.tag} (${member.id})`,
      newState.serverMute ? colors.red : colors.green
    );
  }

  if (oldState.serverDeaf !== newState.serverDeaf) {
    log(
      newState.guild,
      'member',
      newState.serverDeaf ? 'Server Deafen Applied' : 'Server Deafen Removed',
      `${member.user.tag} (${member.id})`,
      newState.serverDeaf ? colors.red : colors.green
    );
  }
});

client.on(Events.ChannelCreate, (channel) => {
  if (!channel.guild) return;
  log(channel.guild, 'channel', 'Channel Created', `${channel.name} (${channel.id})`, colors.green);
});

client.on(Events.ChannelDelete, (channel) => {
  if (!channel.guild) return;
  log(channel.guild, 'channel', 'Channel Deleted', `${channel.name} (${channel.id})`, colors.red);
});

client.on(Events.ChannelUpdate, (oldChannel, newChannel) => {
  if (!newChannel.guild) return;
  if (oldChannel.name !== newChannel.name) {
    log(newChannel.guild, 'channel', 'Channel Renamed', `${oldChannel.name} -> ${newChannel.name}`, colors.yellow);
  }
});

client.on(Events.MessageDelete, (message) => {
  if (!message.guild || message.author?.bot) return;
  log(
    message.guild,
    'message',
    'Message Deleted',
    `Author: ${message.author?.tag || 'Unknown'}\nChannel: ${message.channel}`,
    colors.red,
    [{ name: 'Content', value: message.content?.slice(0, 1000) || '(no text, probably an attachment)' }]
  );
});

client.on(Events.MessageUpdate, (oldMessage, newMessage) => {
  if (!newMessage.guild || newMessage.author?.bot) return;
  if (oldMessage.content === newMessage.content) return;
  log(
    newMessage.guild,
    'message',
    'Message Edited',
    `Author: ${newMessage.author?.tag || 'Unknown'}\nChannel: ${newMessage.channel}`,
    colors.yellow,
    [
      { name: 'Before', value: oldMessage.content?.slice(0, 500) || '(empty)' },
      { name: 'After', value: newMessage.content?.slice(0, 500) || '(empty)' },
    ]
  );
});

process.on('unhandledRejection', (err) => {
  console.log('Unhandled error:', err.message);
});

client.login(token);
