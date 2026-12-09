if (process.env.NODE_ENV === 'production') throw new Error('Use server.mjs in production.');
process.env.SIDE_A_DEV_MODE = '1';
const { startApp } = await import('./server.mjs');
startApp();
