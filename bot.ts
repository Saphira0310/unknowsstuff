import { Client, GatewayIntentBits, Events, EmbedBuilder, type ChatInputCommandInteraction } from 'discord.js';
import chalk from 'chalk';
import { spawn, type ChildProcess } from 'child_process';
import { commands } from './src/commands';

const BOT_TOKEN = process.env.BOT_TOKEN as string;

if (!BOT_TOKEN) {
	console.error(chalk.red('BOT_TOKEN is required in .env'));
	process.exit(1);
}

interface UserSession {
	token: string;
	running: boolean;
	process: ChildProcess | null;
	activeQuests: string[];
}

const sessions = new Map<string, UserSession>();

const bot = new Client({
	intents: [GatewayIntentBits.Guilds],
});

bot.once(Events.ClientReady, async (readyBot) => {
	console.log(chalk.cyan(`Bot logged in as ${readyBot.user.tag}`));

	const { REST } = await import('@discordjs/rest');
	const rest = new REST({ version: '10' }).setToken(BOT_TOKEN);

	try {
		console.log(chalk.gray('Registering slash commands...'));
		await rest.put(`/applications/${readyBot.user.id}/commands`, {
			body: commands.map((c) => c.toJSON()),
		});
		console.log(chalk.green('Slash commands registered.'));
	} catch (err) {
		console.error(chalk.red('Failed to register commands:'), err);
	}
});

function startQuestProcess(interaction: ChatInputCommandInteraction, userToken: string) {
	const userId = interaction.user.id;
	const session = sessions.get(userId);

	if (session?.running) {
		return interaction.reply({ content: 'Quests are already running!', ephemeral: true });
	}

	interaction.deferReply({ ephemeral: true });

	const child = spawn('npx', ['tsx', '--env-file=.env', 'quest-worker.ts'], {
		cwd: process.cwd(),
		env: { ...process.env, USER_TOKEN: userToken },
		stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
	});

	let progressLines: string[] = [];
	let questNames: string[] = [];

	child.stdout?.on('data', (data: Buffer) => {
		const lines = data.toString().split('\n').filter(Boolean);
		lines.forEach((line) => {
			questNames.push(line);
			progressLines.push(line);
		});
	});

	child.stderr?.on('data', (data: Buffer) => {
		console.error(chalk.red(`Worker error: ${data}`));
	});

	child.on('message', (msg: any) => {
		if (msg.type === 'done') {
			const sess = sessions.get(userId);
			if (sess) sess.running = false;

			const embed = new EmbedBuilder()
				.setColor(0x00ff00)
				.setTitle('All Quests Finished!')
				.setDescription(msg.successCount > 0
					? `**${msg.successCount}** quest(s) completed successfully.`
					: 'Quest processing finished.')
				.setTimestamp();

			interaction.editReply({ embeds: [embed] }).catch(() => {});

			try {
				interaction.user.send({ embeds: [embed] });
			} catch {}
		}
	});

	child.on('close', () => {
		const sess = sessions.get(userId);
		if (sess) {
			sess.running = false;
			sess.process = null;
		}
	});

	sessions.set(userId, {
		token: userToken,
		running: true,
		process: child,
		activeQuests: questNames,
	});

	const embed = new EmbedBuilder()
		.setColor(0x00ff00)
		.setTitle('Quest Auto-Complete Started')
		.setDescription('Fetching quests and starting auto-completion...')
		.setTimestamp();

	interaction.editReply({ embeds: [embed] });
}

bot.on(Events.InteractionCreate, async (interaction) => {
	if (!interaction.isChatInputCommand()) return;

	const { commandName, user } = interaction;

	if (commandName === 'help') {
		const embed = new EmbedBuilder()
			.setColor(0x5865f2)
			.setTitle('Auto Quest Bot - Commands')
			.setDescription('Automatically complete Discord quests.')
			.addFields(
				{ name: '/token <token>', value: 'Set your Discord user token (required first)' },
				{ name: '/start', value: 'Start auto-completing quests' },
				{ name: '/stop', value: 'Stop quest auto-completion' },
				{ name: '/status', value: 'Check current quest progress' },
			)
			.setFooter({ text: 'Use /token first, then /start' });
		return interaction.reply({ embeds: [embed], ephemeral: true });
	}

	if (commandName === 'token') {
		const inputToken = interaction.options.getString('token', true);
		const session = sessions.get(user.id);
		if (session?.running) {
			return interaction.reply({ content: 'Stop the bot first.', ephemeral: true });
		}
		sessions.set(user.id, {
			token: inputToken,
			running: false,
			process: null,
			activeQuests: [],
		});
		return interaction.reply({
			content: 'Token saved! Use `/start` to begin.',
			ephemeral: true,
		});
	}

	if (commandName === 'start') {
		const session = sessions.get(user.id);
		if (!session?.token) {
			return interaction.reply({
				content: 'Set your token first with `/token <token>`',
				ephemeral: true,
			});
		}
		return startQuestProcess(interaction, session.token);
	}

	if (commandName === 'stop') {
		const session = sessions.get(user.id);
		if (!session?.running || !session.process) {
			return interaction.reply({ content: 'No quests running.', ephemeral: true });
		}
		session.process.kill('SIGTERM');
		session.running = false;
		session.process = null;
		return interaction.reply({ content: 'Stopped.', ephemeral: true });
	}

	if (commandName === 'status') {
		const session = sessions.get(user.id);
		if (!session) {
			return interaction.reply({
				content: 'No session. Use `/token` then `/start`.',
				ephemeral: true,
			});
		}
		const embed = new EmbedBuilder()
			.setColor(session.running ? 0x00ff00 : 0xff0000)
			.setTitle('Quest Status')
			.addFields(
				{ name: 'Status', value: session.running ? 'Running' : 'Idle', inline: true },
				{ name: 'Token', value: session.token ? 'Set' : 'Not set', inline: true },
			)
			.setTimestamp();
		if (session.activeQuests.length > 0) {
			embed.addFields({
				name: 'Active Quests',
				value: session.activeQuests.join(', ') || 'None',
			});
		}
		return interaction.reply({ embeds: [embed], ephemeral: true });
	}
});

bot.login(BOT_TOKEN);
