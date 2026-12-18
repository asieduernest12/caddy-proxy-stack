<?php

use App\Http\Controllers\ApiController;
use Illuminate\Support\Facades\Route;

Route::get('/hello', [ApiController::class, 'hello']);
Route::get('/time', [ApiController::class, 'time']);
Route::get('/health', [ApiController::class, 'health']);
Route::get('/config', [ApiController::class, 'config']);
Route::post('/broadcast', [ApiController::class, 'broadcast']);
