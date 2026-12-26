// 鑽石商店的商品與價格由遊戲和本機多人伺服器共用。
(function(root){
 const products=Object.freeze([Object.freeze({itemId:990202,count:1,cost:300}),Object.freeze({itemId:990204,count:1,cost:10})]);
 if(typeof module==='object'&&module.exports)module.exports=products;
 else root.DIAMOND_SHOP_PRODUCTS=products;
})(typeof window!=='undefined'?window:globalThis);
