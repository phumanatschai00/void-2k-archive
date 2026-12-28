import type {Product, Promotion} from './domain.ts'
export const products:Product[]=[
  {id:'ash',version:1,sku:'VD-M01-ASH',name:'Ash Gothic Fur-Trim Zip Hoodie',collection:'Menswear',price:4990,sale:null,
   image:'./ash.webp',weight:480,fabric:'Brushed French terry',fit:'Boxy oversized',trim:'Shaggy taupe faux fur',detail:'Distressed gothic eagle print',hardware:'Heavy-gauge gunmetal zip',
   description:'Washed heather grey French terry with a dropped shoulder and wide ribbing. A distressed plastisol eagle and cross wrap from the chest onto the shoulder above a split kangaroo pocket.',
   stock:{S:4,M:12,L:9,XL:2},threshold:3},
  {id:'obsidian',version:1,sku:'VD-W02-OBS',name:'Obsidian Fur-Trim Cropped Zip Hoodie',collection:'Womenswear',price:4590,sale:null,
   image:'./obsidian.webp',weight:420,fabric:'Cotton fleece',fit:'Cropped, cinched waist',trim:'Ivory high-pile faux fur',detail:'Embroidered heritage crest',hardware:'Concealed tonal metal zip',
   description:'Sculpted matte obsidian fleece, cut close through the waist with elongated tapered sleeves. A small white heritage crest is embroidered at the left chest below a deep ivory-trimmed hood.',
   stock:{S:7,M:10,L:5,XL:1},threshold:3}
]
export const promotions:Promotion[]=[
  {id:'drop',version:1,name:'Archive drop',code:'',scope:'Storewide',type:'Percent',value:20,active:true,start:'',end:''},
  {id:'welcome',version:1,name:'Member welcome',code:'VOID10',scope:'Storewide',type:'Percent',value:10,active:true,start:'',end:''}
]
