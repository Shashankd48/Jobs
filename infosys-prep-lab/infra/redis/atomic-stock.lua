-- ============================================================================
-- Atomic Redis Lua Scripts (Single-threaded atomic execution on Redis!)
-- Zero round-trip race conditions between GET -> check -> DECRBY.
-- ============================================================================

-- Script 1: Flash-Sale Stock Decrement with Idempotency Key
-- KEYS[1] = stock:{sku}
-- KEYS[2] = idem:{request_id}
-- ARGV[1] = quantity
-- ARGV[2] = idem_ttl_seconds
-- Returns:
--   {1, remaining_stock}  -> reserved successfully
--   {0, current_stock}    -> out of stock
--   {-1, current_stock}   -> duplicate request (idempotent hit)
--   {-2, 0}               -> key missing (cold cache — load from DB!)

local existing = redis.call('GET', KEYS[2])
if existing then
  local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
  return { -1, cur }
end

local stock_raw = redis.call('GET', KEYS[1])
if not stock_raw then
  return { -2, 0 }
end

local stock = tonumber(stock_raw)
local qty = tonumber(ARGV[1])

if stock < qty then
  return { 0, stock }
end

local remaining = redis.call('DECRBY', KEYS[1], qty)
redis.call('SET', KEYS[2], '1', 'EX', tonumber(ARGV[2]))
return { 1, remaining }


-- ============================================================================
-- Script 2: Sliding Window Log Rate Limiter (Zero boundary-burst flaw!)
-- KEYS[1] = rl:{user_id}:{route}
-- ARGV[1] = now_ms
-- ARGV[2] = window_ms
-- ARGV[3] = max_requests
-- ARGV[4] = unique_member (now_ms .. ":" .. random)
-- Returns: { allowed (1/0), current_count, retry_after_ms }
-- ============================================================================
-- local key = KEYS[1]
-- local now = tonumber(ARGV[1])
-- local window = tonumber(ARGV[2])
-- local limit = tonumber(ARGV[3])
-- local member = ARGV[4]
--
-- redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
-- local count = redis.call('ZCARD', key)
-- if count >= limit then
--   local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
--   local retry_after = math.max(0, window - (now - tonumber(oldest[2])))
--   return { 0, count, retry_after }
-- end
-- redis.call('ZADD', key, now, member)
-- redis.call('PEXPIRE', key, window)
-- return { 1, count + 1, 0 }
