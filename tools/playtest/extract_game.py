# Pulls the game logic (first <script> in index.html) out of the release and strips embedded images.
import re, sys
src = open(sys.argv[1] if len(sys.argv) > 1 else 'index.html').read()
code = re.findall(r'<script[^>]*>(.*?)</script>', src, re.S)[0]
open('game.stripped.js', 'w').write(re.sub(r'data:[a-z/+]+;base64,[A-Za-z0-9+/=]+', 'DATAURI', code))
