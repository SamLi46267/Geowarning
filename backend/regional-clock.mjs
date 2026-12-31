// Cloudflare Cron Triggers only. No inbound HTTP handler or site traffic.
export const workflows = new Map([
  ['7,27,47 * * * *', 'collect-jma.yml'],
  ['13,43 * * * *', 'collect-meteoalarm.yml']
]);

export default {
  async scheduled(controller, env) {
    const workflow = workflows.get(controller.cron);
    if (!workflow) throw new Error('Unexpected regional schedule');
    if (!env.NDW_ACTIONS_TOKEN) throw new Error('Missing NDW_ACTIONS_TOKEN');

    const response = await fetch(
      'https://api.github.com/repos/SamLi46267/Geowarning/actions/workflows/' + workflow + '/dispatches',
      {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + env.NDW_ACTIONS_TOKEN,
          'User-Agent': 'GeoWarning-regional-clock',
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28'
        },
        body: JSON.stringify({ref: 'main', inputs: {scheduled_refresh: true}})
      }
    );
    if (!response.ok) throw new Error(workflow + ' dispatch failed with HTTP ' + response.status);
    console.log(workflow, new Date(controller.scheduledTime).toISOString(), response.status);
  }
};
