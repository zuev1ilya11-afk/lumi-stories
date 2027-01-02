"""Generate localized, spoiler-free story share posters from owned cover art."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
ROOT=Path(__file__).resolve().parents[3]
ASSETS=ROOT/'public/assets'
STORIES={
 'last-online':('last-online/cover.webp',['Last Seen','마지막 접속','Zuletzt online'],(214,182,239)),
 'house-of-black-roses':('house-of-black-roses/v1/ravenhall-exterior.webp',['House of\nBlack Roses','검은 장미의 저택','Haus der\nschwarzen Rosen'],(231,189,134)),
 'memory-for-two':('memory-for-two/ep1/wedding.webp',['A Memory for Two','두 사람의 기억','Erinnerung für zwei'],(239,185,182)),
}
SERIF='/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'
CJK='/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc'
def font(size,ko=False):
 return ImageFont.truetype(CJK if ko else SERIF,size,index=1 if ko else 0)
for sid,(art,titles,accent) in STORIES.items():
 for lang,title,sub in zip(('en','ko','de'),titles,('INTERACTIVE STORY','인터랙티브 이야기','INTERAKTIVE GESCHICHTE')):
  img=ImageOps.fit(Image.open(ASSETS/art).convert('RGB'),(900,1600),method=Image.Resampling.LANCZOS)
  overlay=Image.new('RGBA',img.size,(0,0,0,0));d=ImageDraw.Draw(overlay)
  for y in range(1600):
   a=max(0,min(230,int(230*(y-760)/530))) if y>760 else max(0,int(130*(1-y/320)))
   d.line((0,y,900,y),fill=(14,11,22,a))
  img=Image.alpha_composite(img.convert('RGBA'),overlay);d=ImageDraw.Draw(img)
  d.rectangle((35,35,865,1565),outline=(*accent,150),width=2)
  d.text((450,130),'L U M I',font=font(54),fill=(251,239,235),anchor='mm')
  d.line((390,1140,510,1140),fill=accent,width=3)
  size=68
  while max(d.textlength(line,font=font(size,lang=='ko')) for line in title.split('\n'))>765:size-=2
  d.multiline_text((450,1260),title,font=font(size,lang=='ko'),fill=(255,247,240),anchor='mm',align='center',spacing=12)
  d.text((450,1435),sub,font=font(28,lang=='ko'),fill=accent,anchor='mm')
  d.text((450,1500),'@lumi_history_bot',font=font(26),fill=(229,218,222),anchor='mm')
  img.convert('RGB').save(ASSETS/'share'/f'{sid}.{lang}.jpg',quality=90,optimize=True)
