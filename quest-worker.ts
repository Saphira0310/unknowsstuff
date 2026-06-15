import { GatewayDispatchEvents } from 'discord-api-types/v10';
import chalk from 'chalk';
import Table from 'cli-table3';
import figlet from 'figlet';
import { ClientQuest } from './src/client';

const USER_TOKEN = process.env.USER_TOKEN as string;

if (!USER_TOKEN) {
	console.error(chalk.red('No user token provided'));
	process.exit(1);
}

const client = new ClientQuest(USER_TOKEN);

type UserInfo = { username: string; id: string };

client.once(
	GatewayDispatchEvents.Ready,
	async ({ data }: { data: { user: UserInfo } }) => {
		console.log(chalk.cyan(`Connected as ${data.user.username}`));

		try {
			await client.fetchQuests();
			const manager = client.questManager;
			const validQuests = manager?.filterQuestsValid() ?? [];

			if (validQuests.length === 0) {
				console.log(chalk.yellow('No valid quests found.'));
				process.send?.({ type: 'done', successCount: 0 });
				process.exit(0);
			}

			validQuests.forEach((quest) => {
				const name = quest.config?.messages?.quest_name || quest.id;
				console.log(chalk.gray(`  > ${name}`));
			});

			const results = await Promise.allSettled(
				validQuests.map((quest) => manager!.doingQuest(quest)),
			);

			const successCount = results.filter((r) => r.status === 'fulfilled').length;
			const failCount = results.filter((r) => r.status === 'rejected').length;

			console.log(chalk.green(`\nDone: ${successCount} succeeded, ${failCount} failed.`));

			process.send?.({ type: 'done', successCount });
			process.exit(0);
		} catch (err: any) {
			console.error(chalk.red(`Error: ${err.message}`));
			process.exit(1);
		}
	},
);

client.connect();
