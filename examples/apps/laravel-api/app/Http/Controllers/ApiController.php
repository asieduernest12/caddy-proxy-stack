<?php

namespace App\Http\Controllers;

use App\Events\GameUpdated;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ApiController extends Controller
{
    public function hello(Request $request): JsonResponse
    {
        $name = trim((string) $request->query('name', 'Atlas'));

        return response()->json([
            'service' => 'laravel-api',
            'framework' => 'Laravel '.app()->version(),
            'php' => PHP_VERSION,
            'hostname' => gethostname() ?: 'unknown',
            'message' => 'Hello, '.($name !== '' ? $name : 'Atlas').'!',
            'time' => now()->toIso8601String(),
        ]);
    }

    public function time(): JsonResponse
    {
        return response()->json([
            'service' => 'laravel-api',
            'hostname' => gethostname() ?: 'unknown',
            'time' => now()->toIso8601String(),
        ]);
    }

    public function health(): JsonResponse
    {
        return response()->json([
            'status' => 'ok',
            'service' => 'laravel-api',
        ]);
    }

    public function config(): JsonResponse
    {
        return response()->json([
            'realtime' => [
                'driver' => 'reverb',
                'key' => config('broadcasting.connections.reverb.key'),
                'path' => config('reverb.browser_path', '/ws'),
            ],
        ]);
    }

    public function broadcast(Request $request): JsonResponse
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:200'],
            'client' => ['nullable', 'string', 'max:80'],
        ]);

        broadcast(new GameUpdated($data['message'], $data['client'] ?? 'anonymous'));

        return response()->json([
            'status' => 'broadcast',
            'service' => 'laravel-api',
            'event' => 'GameUpdated',
            'at' => now()->toIso8601String(),
        ]);
    }
}
