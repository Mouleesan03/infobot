<?php
/**
 * Plugin Name: Infonits Agent Connector
 * Description: Provides a signed, read-only health endpoint for the private Infonits AI Agent.
 * Version: 1.0.0
 * Author: Infonits
 * Author URI: https://infonits.io
 * Requires at least: 6.0
 * Requires PHP: 8.0
 * License: GPL-2.0-or-later
 */

if (!defined('ABSPATH')) { exit; }

final class Infonits_Agent_Connector {
    private const OPTION_SECRET = 'infonits_agent_connector_secret';
    private const NAMESPACE = 'infonits-agent/v1';

    public static function init(): void {
        add_action('rest_api_init', [self::class, 'register_routes']);
        add_action('admin_menu', [self::class, 'register_settings_page']);
        add_action('admin_init', [self::class, 'register_settings']);
    }

    public static function register_routes(): void {
        register_rest_route(self::NAMESPACE, '/status', [
            'methods' => 'GET',
            'callback' => [self::class, 'status'],
            'permission_callback' => [self::class, 'verify_signature'],
        ]);
    }

    public static function verify_signature(WP_REST_Request $request) {
        $secret = (string) get_option(self::OPTION_SECRET, '');
        $timestamp = (string) $request->get_header('x-infonits-timestamp');
        $signature = (string) $request->get_header('x-infonits-signature');
        if ($secret === '' || $timestamp === '' || $signature === '' || !ctype_digit($timestamp)) {
            return new WP_Error('infonits_forbidden', 'Connector authentication failed.', ['status' => 403]);
        }
        if (abs(time() - (int) $timestamp) > 300) {
            return new WP_Error('infonits_expired', 'Connector request expired.', ['status' => 403]);
        }
        $host = (string) wp_parse_url(home_url('/'), PHP_URL_HOST);
        $expected = hash_hmac('sha256', $timestamp . ':' . $host, $secret);
        if (!hash_equals($expected, $signature)) {
            return new WP_Error('infonits_forbidden', 'Connector authentication failed.', ['status' => 403]);
        }
        return true;
    }

    public static function status(): WP_REST_Response {
        require_once ABSPATH . 'wp-admin/includes/update.php';
        wp_update_plugins();
        wp_update_themes();
        $plugin_updates = get_site_transient('update_plugins');
        $theme_updates = get_site_transient('update_themes');
        return new WP_REST_Response([
            'site_url' => home_url('/'),
            'core_version' => get_bloginfo('version'),
            'php_version' => PHP_VERSION,
            'plugin_updates' => is_object($plugin_updates) && isset($plugin_updates->response) ? count($plugin_updates->response) : 0,
            'theme_updates' => is_object($theme_updates) && isset($theme_updates->response) ? count($theme_updates->response) : 0,
            'debug_mode' => defined('WP_DEBUG') && WP_DEBUG,
            'checked_at' => gmdate('c'),
        ], 200, ['Cache-Control' => 'no-store']);
    }

    public static function register_settings_page(): void {
        add_options_page('Infonits Agent Connector', 'Infonits Agent', 'manage_options', 'infonits-agent-connector', [self::class, 'settings_page']);
    }

    public static function register_settings(): void {
        register_setting('infonits_agent_connector', self::OPTION_SECRET, [
            'type' => 'string',
            'sanitize_callback' => static fn($value) => trim(sanitize_text_field((string) $value)),
            'show_in_rest' => false,
        ]);
    }

    public static function settings_page(): void {
        if (!current_user_can('manage_options')) { return; }
        ?>
        <div class="wrap">
            <h1>Infonits Agent Connector</h1>
            <p>This plugin exposes read-only WordPress health information to your private Infonits AI Agent.</p>
            <form method="post" action="options.php">
                <?php settings_fields('infonits_agent_connector'); ?>
                <table class="form-table"><tr>
                    <th scope="row"><label for="infonits-agent-secret">Connector secret</label></th>
                    <td><input id="infonits-agent-secret" name="<?php echo esc_attr(self::OPTION_SECRET); ?>" type="password" class="regular-text" value="<?php echo esc_attr((string) get_option(self::OPTION_SECRET, '')); ?>" autocomplete="new-password" /><p class="description">Use the same private secret configured in the Infonits Agent. Never send it by email or chat.</p></td>
                </tr></table>
                <?php submit_button('Save connector settings'); ?>
            </form>
        </div>
        <?php
    }
}

Infonits_Agent_Connector::init();
