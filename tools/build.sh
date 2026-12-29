#!/bin/bash
# Run before publishing (from the game's folder):
#   1. a small lossless .webp copy of every new or changed .png (checked dot by dot)
#   2. the list of everything the page needs, put into index.html so the browser asks for it all at once
#   3. files.json: every file and its fingerprint (see sw.js)
set -e
ASE="${ASEPRITE:-/c/Program Files (x86)/Steam/steamapps/common/Aseprite/Aseprite.exe}"
L=$(mktemp); find assets -name '*.png' | sort | while read -r f; do [ "${f%.png}.webp" -nt "$f" ] || echo "$f"; done > "$L"
if [ -s "$L" ]; then "$ASE" -b --script-param list="$(cygpath -m "$L")" --script tools/webp.lua | tail -3; fi
while read -r f; do [ -s "${f%.png}.webp" ] || { echo "no copy of $f"; exit 1; }; done < "$L"; rm -f "$L"
perl -e '
  my @l; for (glob("assets/title/*.webp")) { push @l, qq{  <link rel="preload" as="image" href="$_" fetchpriority="high">} }
  for (glob("src/*.js")) { push @l, qq{  <link rel="modulepreload" href="$_">} }
  for (glob("assets/*.webp assets/art/*.webp assets/pets/*.webp")) { push @l, qq{  <link rel="preload" as="image" href="$_">} }
  local $/; open F, "<:raw", "index.html"; my $t = <F>; close F; $t =~ s/\r\n/\n/g; my $b = join("\n", @l);
  $t =~ s/(<!-- files:.*?-->\n).*?(  <!-- end of files -->)/$1$b\n$2/s or die "index.html: no place for the files";
  open F, ">:raw", "index.html"; print F $t; close F;'
git add index.html style.css sw.js src assets tools README.md 2>/dev/null
git ls-files -s index.html style.css src assets | perl -ne '
  my ($h, $p) = /^\d+ (\w+) \d\t(.*)$/ or die; next if $p =~ /\.(png|jpg|md)$/; push @f, qq{"$p":"$h"};
  END { open O, ">:raw", "files.json"; print O "{\n" . join(",\n", @f) . "\n}\n"; print scalar(@f) . " files listed\n" }'
git add files.json 2>/dev/null
