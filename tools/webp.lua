-- Aseprite: a .webp copy of every picture in the list (lossless), checked dot by dot against the original.
local n, bad = 0, 0
for path in io.lines(app.params.list) do
  local a = Image{ fromFile = path }
  if a.colorMode ~= ColorMode.RGB then local s = app.open(path); app.command.ChangePixelFormat{ format = "rgb" }; a = Image(s.spec); a:drawSprite(s, 1); s:close() end
  local out = path:gsub("%.png$", ".webp")
  a:saveAs(out)
  local b, ok = Image{ fromFile = out }, true
  if b.width ~= a.width or b.height ~= a.height then ok = false else
    for y = 0, a.height - 1 do for x = 0, a.width - 1 do
      local p, q = a:getPixel(x, y), b:getPixel(x, y)
      if p ~= q and (app.pixelColor.rgbaA(p) > 0 or app.pixelColor.rgbaA(q) > 0) then ok = false end
    end if not ok then break end end
  end
  n = n + 1; if not ok then bad = bad + 1; print("DIFFERENT " .. path); os.remove(out) end
end
print(n .. " pictures, " .. bad .. " different")
