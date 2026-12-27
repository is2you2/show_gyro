<script lang="ts">
	import {onMount} from 'svelte';
	import {Camera,Smartphone,RotateCcw,Grid3x3,Maximize,Minimize,Mouse,Activity,X,Copy,Check} from 'lucide-svelte';
	import QRCode from 'qrcode';
	import logo from '#lib/assets/favicon.svg';
	import {createScene} from '#lib/scene.ts';
	import {session,type Angles} from '#lib/session.ts';

	let canvas:HTMLCanvasElement, dialog:HTMLDialogElement;
	let bridge:ReturnType<typeof session>, scene:ReturnType<typeof createScene>|undefined;
	let mobile=$state(false), live=$state(false), grid=$state(true), full=$state(false), busy=$state(false), copied=$state(false);
	let invite=$state(''), qr=$state(''), message=$state(''), error=$state(''), graphicsError=$state(false);
	const initial:Angles=[-24,16,-32,0];
	let angles=$state<Angles>([...initial]), history=$state<Angles[]>([]);
	let hz=$state(0), count=0, since=0;
	const labels=['Alpha','Beta','Gamma'], colors=['#ff728b','#55e1bc','#669fff'];
	const statuses:Record<string,string>={prompt:'Ember에서 기울기 제어를 허용해 주세요',granted:'센서 수신 대기 중',denied:'센서 권한이 거부되었습니다',unsupported:'센서 데이터를 받을 수 없습니다',stopped:'센서가 중지되었습니다',sending:'방향 값 전송 중'};
	function update(a:Angles,first=false){
		angles=a;
		scene?.rotate(...a,first);
		history=[...history.slice(-59),a];
	}
	function read(a:Angles){
		update(a);
		if(mobile)message='sending';
		count++;
	}
	function setLive(value:boolean){
		live=value;
		message=value?'센서 수신 대기 중':'연결 대기 중';
		hz=count=0;since=performance.now();
		if(value){dialog.close();history=[];scene?.rotate(0,0,0,0,true)}
	}
	async function open(){
		if(busy)return;
		busy=true;error='';message='연결 중…';
		try{
			invite=await bridge.open()||'';
			if(!mobile)qr=await QRCode.toDataURL(invite,{width:320,margin:3});
			if(!live)message='연결 대기 중';
		}catch(e){error=String((e as Error).message);message='연결 실패'}
		finally{busy=false}
	}
	function connect(){
		dialog.showModal();
		if(!invite&&!live)void open();
	}
	async function close(){
		invite=qr=error='';
		dialog.close();
		await bridge.close();
	}
	async function copy(){
		try{await navigator.clipboard.writeText(invite);copied=true;setTimeout(()=>copied=false,1600)}
		catch{error='아래 링크를 길게 눌러 복사해 주세요.'}
	}
	let cameraMode=$state(false), panel=$state(false);
	let view=$state([0,0,0]);
	const faces:[string,number,number][]=[
		['앞면',0,0],['뒷면',180,0],['윗면',0,90],['아랫면',0,-90],['왼쪽',90,0],['오른쪽',-90,0]
	];
	function setView(values:number[],base?:'device'|'world'){
		view=values;
		scene?.camera(view[0],view[1],view[2],base);
	}
	function wrap(n:number){return Math.round(n-360*Math.floor((n+180)/360))}
	function drag(e:PointerEvent){
		if(!canvas.hasPointerCapture(e.pointerId))return;
		if(live||cameraMode){
			setView([wrap(view[0]+e.movementX),wrap(view[1]+e.movementY),view[2]]);
			return;
		}
		const [a,b,g]=angles;
		update([a,(b-e.movementY*.45)%360,(g+e.movementX*.45)%360,0]);
	}
	async function fullscreen(){
		try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
		catch{error='이 브라우저에서는 전체 화면을 사용할 수 없습니다.';dialog.showModal()}
	}
	onMount(()=>{
		mobile=new URLSearchParams(location.search).get('sender')==='1';
		bridge=session(mobile,s=>{message=s;if(s==='방이 종료되었습니다')invite=qr=''},read,setLive);
		if(mobile){angles=[0,0,0,0];void open()}
		else{
			try{scene=createScene(canvas);update([...initial],true)}catch(e){console.error(e);graphicsError=true}
		}
		const timer=setInterval(()=>{
			const now=performance.now();
			if(live){
				hz=Math.round(count*1000/(now-since));count=0;since=now;
				if(hz&& !mobile)message='수신 중';
				if(!hz&&(message==='수신 중'||message==='sending'))message='센서 수신 대기 중';
			}
		},1000);
		function change(){full=!!document.fullscreenElement}
		document.addEventListener('fullscreenchange',change);
		return ()=>{clearInterval(timer);document.removeEventListener('fullscreenchange',change);bridge.dispose();scene?.dispose()};
	});
</script>
<svelte:head><title>GyroScope · 기기 방향 모니터</title></svelte:head>
<header>
	<h1><img src={logo} alt=""/>GyroScope</h1>
	<div class={["status",{live}]}><i></i>{live?'연결됨':'연결 대기 중'}</div>
	{#if !mobile}<button class="primary" onclick={connect}><Smartphone size={17}/>{live?'연결 관리':'기기 연결'}</button>{/if}
</header>
<main class={{mobile}}>
	{#if mobile}
		<h2>{statuses[message]||message}</h2>
		{#if error}<p>{error}</p>{/if}
	{:else}
		{#if grid}<div class="floor"></div>{/if}
		<div class="shadow"></div>
	{/if}
	<canvas hidden={mobile} bind:this={canvas} onpointerdown={e=>canvas.setPointerCapture(e.pointerId)} onpointermove={drag}></canvas>
	{#if graphicsError}<p class="warning">캔버스를 초기화할 수 없습니다.</p>{/if}
	<section>
		<h3><Activity size={17} color="#ac92ff"/> 방향 데이터 <small>{hz} Hz</small></h3>
		{#each labels as label,i}
			<div class="row" style:--color={colors[i]}>
				<b>{['α','β','γ'][i]}</b>{label}
				<svg viewBox="0 0 60 32" aria-hidden="true">
					<polyline points={'0,16 '+history.map((a,j)=>(61-history.length+j)+','+(16-13*Math.sin((a[i]-history[0][i])*Math.PI/180))).join(' ')} />
				</svg>
				<strong>{angles[i].toFixed(1)}°</strong>
			</div>
		{/each}
	</section>
	{#if mobile}
		{#if live}<button onclick={()=>bridge.startSensor()}>센서 다시 시작</button>
		{:else}<button disabled={busy} onclick={async()=>{await close();await open()}}>다시 연결</button>{/if}
	{:else}
		<div class="axes" aria-hidden="true">
			{#each ['X','Y','Z'] as axis,i}<span style:--color={colors[i]}>{axis}</span>{/each}
		</div>
		<div class="hint">{#if live}{message} · 드래그로 카메라 회전{:else}<Mouse size={16}/>드래그하여 {cameraMode?'카메라':'기기'} 회전{/if}</div>
		<aside>
			<button class="camera" aria-expanded={panel} onclick={()=>{panel=!panel;if(panel)cameraMode=true}}>
				<Camera size={17}/> 카메라 {#if panel}<X size={15}/>{/if}
			</button>
			{#if panel}
				<div class="controls">
					{#if !live}
						<div class="modes">
							<button aria-pressed={!cameraMode} onclick={()=>cameraMode=false}>기기 회전</button>
							<button aria-pressed={cameraMode} onclick={()=>cameraMode=true}>카메라 회전</button>
						</div>
					{/if}
					<h4>현재 자세에서 바라볼 면</h4>
					<div class="faces">
						{#each faces as [name,yaw,pitch]}
							<button onclick={()=>setView([yaw,pitch,0],'device')}>{name}</button>
						{/each}
					</div>
					{#each ['좌우','상하','기울기'] as name,i}
						<label>{name}
							<input type="range" min="-180" max="180" value={view[i]}
								oninput={e=>setView(view.map((v,j)=>i===j?e.currentTarget.valueAsNumber:v))}/>
							<output>{view[i]}°</output>
						</label>
					{/each}
					<button class="reset" onclick={()=>setView([0,0,0],'world')}><RotateCcw size={14}/> 카메라 초기화</button>
				</div>
			{/if}
		</aside>
		<nav>
			<button title="격자 표시" aria-label="격자 표시" aria-pressed={grid} onclick={()=>grid=!grid}><Grid3x3 size={19}/></button>
			<button title={live?'현재 자세를 기준으로 설정':'회전 초기화'} aria-label={live?'현재 자세를 기준으로 설정':'회전 초기화'} onclick={()=>{if(live)scene?.calibrate();else{history=[];update([...initial])}}}><RotateCcw size={19}/></button>
			<button title="전체 화면" aria-label="전체 화면" onclick={fullscreen}>{#if full}<Minimize size={19}/>{:else}<Maximize size={19}/>{/if}</button>
		</nav>
	{/if}
</main>
<dialog bind:this={dialog}>
	<button class="dismiss" aria-label="닫기" onclick={()=>dialog.close()}><X size={20}/></button>
	<h2>{live?'기기 연결됨':'기기 연결'}</h2>
	{#if error}<p>{error}</p>{/if}
	{#if busy}<p>초대 링크 생성 중…</p>
	{:else if invite}
		{#if !live}
			<p>휴대폰으로 QR 코드를 스캔한 뒤 Ember에서 기울기 제어를 허용해 주세요.</p>
			<img src={qr} width="220" alt="참여 QR 코드"/>
			<a href={invite}>{invite}</a>
			<button class="primary" onclick={copy}>{#if copied}<Check size={16}/>복사됨{:else}<Copy size={16}/>초대 링크 복사{/if}</button>
		{/if}
		<button onclick={close}>연결 종료</button>
	{:else}<button onclick={open}>다시 시도</button>{/if}
</dialog>
<style>
	:global(body){margin:0;background:#0a0b11;color:#f5f5fa;font:14px Arial,sans-serif}
	*{box-sizing:border-box}
	header,h1,h3,.status,button,.row,.hint,nav{display:flex;align-items:center}
	header{height:74px;padding:0 3%;border-bottom:1px solid #ffffff14;gap:25px;background:#101117}
	h1{margin:0 auto 0 0;font-size:22px;letter-spacing:-.7px;gap:10px}
	h1 img{width:35px}
	.status,.hint{gap:9px;color:#adb0c0;font-size:13px}
	i{background:#989bad;width:7px;height:7px;border-radius:100%;box-shadow:0 0 0 4px #ffffff09}
	.live i{background:#58efbf}
	button{border:0;border-radius:9px;justify-content:center;gap:8px;background:#242631;font:600 14px Arial,sans-serif;color:inherit;cursor:pointer;padding:12px 18px}
	.primary{background:#7953ee;box-shadow:inset 0 1px #ffffff36}
	button:hover{filter:brightness(1.2)}
	button:disabled{opacity:.45;cursor:default}
	main{position:relative;height:calc(100dvh - 74px);overflow:hidden;background:radial-gradient(ellipse at 50% 49%,#272044 0%,#131421 42%,#0b0c13 78%)}
	.floor,.shadow,canvas,section,.axes,.hint,nav,.warning{position:absolute}
	.floor{inset:0;perspective:490px;mask-image:linear-gradient(transparent 32%,black 69%,#0007)}
	.floor:before{content:'';position:absolute;inset:-50% -100%;background:linear-gradient(#8880cc38 1px,transparent 1px),linear-gradient(90deg,#8880cc38 1px,transparent 1px);background-size:66px 66px;background-position:center;transform:translateY(18%) rotateX(68deg)}
	.shadow{left:50%;top:83%;width:min(42vh,70vw);height:8%;transform:translate(-50%,-50%);background:radial-gradient(ellipse,#03030bcc,transparent 70%);filter:blur(6px)}
	canvas{width:100%;height:95%;touch-action:none;cursor:grab}
	canvas:active{cursor:grabbing}

	section,nav,dialog{background:#161722e8;border:1px solid #ffffff18;border-radius:16px;box-shadow:0 10px 30px #0002}
	section{top:4.6%;left:3%;padding:0 20px 10px;width:282px;pointer-events:none}
	h3{font-size:14px;margin:0 0 7px;gap:9px;height:55px;border-bottom:1px solid #ffffff14}
	small{margin-left:auto;font:12px monospace;color:#b4b5c7}
	.row{height:49px;gap:10px;color:#c5c6d4}
	b{display:grid;place-items:center;border-radius:8px;background:color-mix(in srgb,var(--color) 12%,transparent);color:var(--color);font-size:17px;width:28px;height:28px}
	strong{font:16px monospace;color:white;width:70px;text-align:right}
	svg{width:54px;margin-left:auto;stroke:var(--color);fill:none;stroke-width:1.6}
	.hint,.warning{bottom:42px;left:50%;transform:translateX(-50%);white-space:nowrap}
	.warning{bottom:45%}
	nav{right:3%;bottom:25px;padding:5px;gap:4px;border-radius:13px}
	nav button,.dismiss{padding:10px;background:transparent;color:#bec0d1}
	nav button:hover,button[aria-pressed=true]{background:#30294d;color:#b39aff}
	.axes{bottom:37px;left:calc(3% + 35px);width:9px;height:9px;border-radius:50%;background:white}
	span{position:absolute;color:var(--color);font:bold 12px Arial;left:36px;top:11px}
	span:before{content:'';position:absolute;right:11px;top:5px;height:2px;width:29px;background:currentColor;transform:rotate(22deg);transform-origin:right}
	span:nth-child(2){left:1px;top:-44px}
	span:nth-child(2):before{right:5px;top:16px;transform:rotate(-90deg)}
	span:nth-child(3){left:-35px;top:11px}
	span:nth-child(3):before{right:-31px;top:-6px;transform:rotate(-22deg)}
	dialog{color:white;padding:26px;width:min(380px,92vw);text-align:center;background:#191a25}
	dialog::backdrop{background:#03030abf;backdrop-filter:blur(6px)}
	h2{font-size:19px}
	dialog button{width:100%;margin-top:12px}
	.dismiss{position:absolute;right:10px;top:0;width:auto}
	dialog img{border-radius:12px}
	a{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#b9a8ff;margin:14px 0}
	p{color:#c4c5d3;line-height:1.7;word-break:keep-all}
	.mobile{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:18px;padding:20px;text-align:center;overflow:auto}
	.mobile section{position:static;width:min(340px,100%)}
	aside{position:absolute;right:3%;top:4.6%;z-index:1;max-height:90%;overflow:auto}
	.camera,.controls{background:#181925;border:1px solid #ffffff20;border-radius:12px;margin-left:auto}
	.camera[aria-expanded=true],.modes button[aria-pressed=true]{background:#39305d;color:#c9baff}
	.controls{margin-top:7px;padding:14px;width:min(270px,94vw)}
	.controls button{font-size:13px;padding:9px}
	.faces,.modes{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:12px}
	.modes{grid-template-columns:1fr 1fr}
	h4{font-size:13px;margin:6px 0 10px;color:#c5c6d4}
	label{display:grid;grid-template-columns:42px 1fr 44px;align-items:center;font-size:13px;height:34px}
	input{width:100%;accent-color:#a48bff}
	output{text-align:right;font:13px monospace}
	.reset{margin-top:10px;width:100%}
	@media(max-width:900px) and (orientation:landscape){
		section{transform:scale(.77);transform-origin:top left}
		.mobile section{transform:none}
	}
	@media(max-width:700px){
		header{height:60px;gap:14px;padding:0 16px}
		h1{font-size:18px;gap:6px}
		h1 img{width:27px}
		.status{font-size:11px}
		header button{padding:10px;font-size:12px}
		main{height:calc(100dvh - 60px)}
	}
	@media(orientation:portrait){
		aside{top:calc(3% + 82px);max-height:calc(95% - 82px)}
		main:not(.mobile) section{display:flex;width:94%;padding:12px 0;top:3%;justify-content:space-evenly}
		main:not(.mobile) :is(h3,svg){display:none}
		main:not(.mobile) .row{display:grid;grid-template-columns:auto auto;gap:4px;font-size:12px}
		main:not(.mobile) b{width:22px;height:22px;font-size:14px}
		main:not(.mobile) strong{grid-column:span 2;text-align:center}
		canvas{height:78%;top:10%}
		.hint{bottom:96px}
		.shadow{top:77%}
	}
</style>
