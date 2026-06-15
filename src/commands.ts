import {
	SlashCommandBuilder,
	type ChatInputCommandInteraction,
	EmbedBuilder,
	ActionRowBuilder,
	ButtonBuilder,
	ButtonStyle,
} from 'discord.js';

export const commands = [
	new SlashCommandBuilder()
		.setName('help')
		.setDescription('Show all available commands'),

	new SlashCommandBuilder()
		.setName('token')
		.setDescription('Set your Discord user token for quest auto-completion')
		.addStringOption((option) =>
			option
				.setName('token')
				.setDescription('Your Discord user token')
				.setRequired(true),
		),

	new SlashCommandBuilder()
		.setName('start')
		.setDescription('Start auto-completing quests'),

	new SlashCommandBuilder()
		.setName('stop')
		.setDescription('Stop quest auto-completion'),

	new SlashCommandBuilder()
		.setName('status')
		.setDescription('Check quest completion status'),
];
