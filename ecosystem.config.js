// PM2 Ecosystem Configuration
// For production deployment without Docker
// Usage: pm2 start ecosystem.config.js

module.exports = {
  apps: [{
    name: 'shopify-acumulus',
    script: './src/index.js',

    // Instance configuration
    instances: 2,                    // Number of instances (use 'max' for CPU count)
    exec_mode: 'cluster',            // Enable cluster mode for load balancing

    // Environment
    env: {
      NODE_ENV: 'production'
    },

    // Logging
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,

    // Restart configuration
    max_memory_restart: '500M',      // Restart if memory exceeds 500MB
    autorestart: true,                // Auto-restart on crash
    watch: false,                     // Don't watch files in production
    max_restarts: 10,                 // Max restarts within min_uptime
    min_uptime: '10s',                // Min uptime before considered stable

    // Advanced features
    kill_timeout: 5000,               // Time to wait before force kill (ms)
    wait_ready: true,                 // Wait for 'ready' event before considering started
    listen_timeout: 10000,            // Max time to wait for listen (ms)

    // Error handling
    exp_backoff_restart_delay: 100,   // Exponential backoff restart delay
  }]
};
