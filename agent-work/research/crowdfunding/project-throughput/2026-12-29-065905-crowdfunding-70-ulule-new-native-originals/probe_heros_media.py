from urllib.request import urlopen,Request
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw
from io import BytesIO
from hashlib import sha256
import re,json, concurrent.futures
page="https://evolstories.com/produits/herosexplore/"
root=Path(__file__).parent
def get(u):
    return urlopen(Request(u,headers={"User-Agent":"Mozilla/5.0"}),timeout=10).read()
source=get(page).decode()
urls=list(dict.fromkeys(re.findall(r'https://evolstories.com/wp-content/uploads/20(?:25|26)/[^" <>]+?\.webp',source)))[:9]
def picture(u):
    try:
        body=get(u)
        return Image.open(BytesIO(body)).convert("RGB"),sha256(body).hexdigest()
    except Exception as e:
        print(u,e)
        return None,None
sheet=Image.new("RGB",(1140,840),"#f4f4f4")
pen=ImageDraw.Draw(sheet)
manifest=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    for i,((img,digest),u) in enumerate(zip(pool.map(picture,urls),urls)):
        if not img:
            continue
        x,y=i%3*380,i//3*280
        thumb=ImageOps.contain(img,(360,248))
        sheet.paste(thumb,(x,y))
        pen.text((x+4,y+251),f"{i}  "+u.split("/")[-1][:37],fill="#252525")
        manifest.append({"index":i,"url":u,"sha256":digest})
sheet.save(root/"heroes-media.jpg")
(root/"heroes-media-manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
