import * as T from 'three';

function wallpaper() {
	const c = document.createElement('canvas');
	c.width = 720;
	c.height = 1500;
	const ctx = c.getContext('2d')!;
	const sky = ctx.createLinearGradient(0,0,720,1100);
	['#271253','#6930df','#b486ff','#3b14aa'].forEach((v,i)=>sky.addColorStop(i/3,v));
	ctx.fillStyle = sky;
	ctx.fillRect(0,0,720,1500);
	for (let i=0;i<5;i++) {
		const y = 750+i*170;
		ctx.beginPath();
		ctx.moveTo(-20,y);
		ctx.bezierCurveTo(380,y-120,290+i*58,y-590+i*73,760,y-690+i*80);
		ctx.lineTo(760,1510);
		ctx.lineTo(-20,1510);
		ctx.closePath();
		const g = ctx.createLinearGradient(300,y-360+i*40,490,y+90);
		[i%2?'#f0caff':'#b4aaff',i%2?'#9356ff':'#7654ff','#4319cd','#16094f','#09072f'].forEach((v,j)=>g.addColorStop([0,.15,.42,.78,1][j],v));
		ctx.fillStyle=g;
		ctx.fill();
		ctx.strokeStyle='#dccaff88';
		ctx.lineWidth=2;
		ctx.stroke();
	}
	ctx.fillStyle='#06060c';
	ctx.beginPath();
	ctx.roundRect(250,28,220,60,30);
	ctx.fill();
	ctx.fillStyle='#252438';
	ctx.beginPath();
	ctx.arc(437,58,14,0,Math.PI*2);
	ctx.fill();
	ctx.fillStyle='white';
	ctx.beginPath();
	ctx.roundRect(235,1467,250,9,5);
	ctx.fill();
	return c;
}

// Orthographic projection. Paint rounded cross sections from far to near.
export function createScene(canvas:HTMLCanvasElement){
	const ctx=canvas.getContext('2d')!;
	const screen=wallpaper();
	const target=new T.Quaternion(), current=new T.Quaternion();
	const reference=new T.Quaternion();
	const view=new T.Quaternion(), anchor=new T.Quaternion(), projected=new T.Quaternion();
	const matrix=new T.Matrix4();
	let frame=0;
	function draw(){
		frame=0;
		current.slerp(target,.35);
		if(current.angleTo(target)<=.0001)current.copy(target);
		const m=matrix.makeRotationFromQuaternion(projected.multiplyQuaternions(view,current)).elements;
		const w=canvas.width,h=canvas.height,s=Math.min(h/580,w/440);
		ctx.resetTransform();
		ctx.clearRect(0,0,w,h);
		const front=m[10]>=0?1:-1;
		function layer(z:number){
			ctx.setTransform(s*m[0],-s*m[1],-s*m[4],s*m[5],w/2+s*m[8]*z,h/2-s*m[9]*z);
		}
		function rect(x:number,y:number,width:number,height:number,r:number,color:string|CanvasGradient){
			ctx.beginPath();
			ctx.roundRect(x,y,width,height,r);
			ctx.fillStyle=color;ctx.fill();
		}
		// Connect the two rims with shaded strips, including edge-on views.
		const points:number[][]=[];
		for(let corner=0;corner<4;corner++){
			for(let j=0;j<=16;j++){
				const a=(corner+j/16)*Math.PI/2;
				const x=(corner===0||corner===3?68:-68)+27*Math.cos(a);
				const y=(corner<2?165:-165)+27*Math.sin(a);
				points.push([x,y,a]);
			}
		}
		ctx.setTransform(s,0,0,s,w/2,h/2);
		function vertex([x,y]:number[],z:number){
			ctx.lineTo(x*m[0]-y*m[4]+z*m[8],-x*m[1]+y*m[5]-z*m[9]);
		}
		for(let i=0;i<points.length;i++){
			const p=points[i],q=points[(i+1)%points.length],a=p[2];
			const nx=Math.cos(a),ny=-Math.sin(a);
			if(nx*m[2]+ny*m[6]<0)continue;
			const light=52+24*(nx*m[1]+ny*m[5])+13*Math.cos(a*5);
			ctx.beginPath();
			vertex(p,-12);vertex(q,-12);vertex(q,12);vertex(p,12);ctx.closePath();
			ctx.fillStyle=ctx.strokeStyle='hsl(247 18% '+light+'%)';
			ctx.lineWidth=.65;ctx.fill();ctx.stroke();
		}
		const side=m[2]>0?1:-1;
		ctx.setTransform(s*m[8],-s*m[9],-s*m[4],s*m[5],w/2+side*95*s*m[0],h/2-side*95*s*m[1]);
		for(const y of side===1?[-62]:[-100,-51]){
			rect(-7,y,14,side===1?64:40,6,'#323042');
			rect(-6,y+1,11,side===1?60:36,5,'#c5c0d5');
		}
		layer(12*front);
		const rim=ctx.createLinearGradient(-95,-192,95,192);
		['#fafaff','#817d98','#ececfa','#68637b','#dedce9'].forEach((c,i)=>rim.addColorStop(i/4,c));
		rect(-95,-192,190,384,27,rim);
		if(front>0){
			rect(-93,-190,186,380,25,'#090910');
			ctx.save();
			rect(-87,-184,174,368,20,'#331b68');
			ctx.clip();ctx.drawImage(screen,-87,-184,174,368);ctx.restore();
		}else{
			rect(-93,-190,186,380,25,'#a09bb7');
			rect(19,-178,62,111,22,'#77738e');
			for(const y of [-148,-98]){
				ctx.beginPath();ctx.arc(50,y,22,0,Math.PI*2);ctx.fillStyle='#171721';ctx.fill();
				ctx.beginPath();ctx.arc(50,y,12,0,Math.PI*2);ctx.fillStyle='#33324a';ctx.fill();
			}
		}
		if(!current.equals(target))update();
	}
	function update(){if(!frame)frame=requestAnimationFrame(draw)}
	const observer=new ResizeObserver(()=>{
		const ratio=Math.min(devicePixelRatio,2);
		canvas.width=canvas.clientWidth*ratio;
		canvas.height=canvas.clientHeight*ratio;
		update();
	});
	observer.observe(canvas);
	return {
		rotate(a:number,b:number,g:number,screen:number,initial:boolean){
			const rad=Math.PI/180;
			target.setFromEuler(new T.Euler(b*rad,g*rad,a*rad,'ZXY'));
			target.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-screen*rad));
			if(initial)reference.identity();
			target.premultiply(reference);
			if(initial)current.copy(target);
			update();
		},
		camera(yaw:number,pitch:number,roll:number,base?:'device'|'world'){
			// Snapshot the pose once so subsequent sensor motion stays visible.
			if(base==='device')anchor.copy(target).invert();
			if(base==='world')anchor.identity();
			const rad=Math.PI/180;
			view.setFromEuler(new T.Euler(pitch*rad,yaw*rad,roll*rad,'ZXY')).multiply(anchor);
			update();
		},
		calibrate(){
			reference.premultiply(target.clone().invert());
			target.identity();
			update();
		},
		dispose(){observer.disconnect();cancelAnimationFrame(frame)}
	};
}
