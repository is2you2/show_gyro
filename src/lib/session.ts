import {connectEmberModule,type Bridge} from './remote-play-sdk.js';
export type Angles=[number,number,number,number];
const descriptor={version:1,id:'show-gyro',title:'GyroScope',controls:[],inputSettings:false,chat:false};

export function session(mobile:boolean,status:(s:string)=>void,read:(a:Angles)=>void,connected:(v:boolean)=>void){
	let api:Bridge|undefined, pc:RTCPeerConnection|undefined, channel:RTCDataChannel|undefined;
	let peer='', config:RTCConfiguration={}, disposed=false, active=false;
	let signals=Promise.resolve();
	let awakeRequested=false;
	function keepAwake(enabled:boolean){
		if(!mobile||!api||awakeRequested===enabled)return;
		awakeRequested=enabled;
		// Ember restores the lock on visibility changes. Older bridges may reject the request.
		void api.screen.keepAwake(enabled).then(state=>{
			if(enabled&&!state.supported)console.info('Ember screen wake lock unavailable');
		}).catch(error=>console.warn('Screen wake lock request failed',error));
	}
	function clear(){
		if(!disposed)keepAwake(false);
		const old=pc;
		pc=undefined;
		channel?.close();
		channel=undefined;
		old?.close();
		peer='';
		connected(false);
		if(mobile)void api?.sensors.stop().catch(()=>{});
	}
	function attach(dc:RTCDataChannel){
		channel=dc;
		dc.onopen=()=>{
			if(channel!==dc)return;
			connected(true);
			if(mobile)void startSensor();
		};
		dc.onclose=()=>{if(channel===dc)clear()};
		if(!mobile)dc.onmessage=({data})=>{
			if(channel!==dc||typeof data!=='string'||data.length>256)return;
			try{
				const a=JSON.parse(data);
				if(Array.isArray(a)&&a.length===4&&a.every(n=>Number.isFinite(n)&&Math.abs(n)<=360))read(a as Angles);
			}catch{ /* Ignore malformed samples. */ }
		};
	}
	async function startSensor(){
		try{status((await api!.sensors.start()).status)}catch{status('센서 시작 실패')}
	}
	function create(id:string){
		peer=id;
		const p=pc=new RTCPeerConnection(config);
		p.onicecandidate=({candidate})=>{if(candidate&&pc===p)api?.send(id,{type:'ice',candidate:candidate.toJSON()})};
		p.onconnectionstatechange=()=>{
			if(p===pc&&p.connectionState==='failed'){clear();status('연결 실패 · 다시 연결해 주세요')}
		};
		p.ondatachannel=e=>{if(mobile&&pc===p&&e.channel.label==='orientation')attach(e.channel)};
		p.onnegotiationneeded=async()=>{
			if(mobile)return;
			try{
				await p.setLocalDescription();
				if(p===pc)api?.send(id,{type:'offer',description:p.localDescription?.toJSON()});
			}catch{if(p===pc)status('연결 협상 실패')}
		};
		return p;
	}
	async function signal(from:string,data:any){
		if(!active)return;
		if(!mobile&&data?.type==='gyro-join'){
			if(pc){if(peer!==from)api?.send(from,{type:'busy'});return}
			attach(create(from).createDataChannel('orientation',{ordered:true,maxRetransmits:0}));
			return;
		}
		if(from!==peer||!pc)return;
		const p=pc;
		if(data.type==='busy'&&mobile){clear();status('이미 다른 기기가 연결되어 있습니다');return}
		if(data.type==='ice')await p.addIceCandidate(data.candidate);
		if(data.type===(mobile?'offer':'answer')){
			await p.setRemoteDescription(data.description);
			if(mobile){
				await p.setLocalDescription();
				if(p===pc)api?.send(from,{type:'answer',description:p.localDescription?.toJSON()});
			}
		}
	}
	function event(e:any){
		if(e.type==='rp:data') signals=signals.then(()=>signal(e.from,e.data)).catch(()=>status('신호 처리 실패'));
		if(e.type==='rp:closed'){active=false;clear();status('방이 종료되었습니다')}
		if(e.type==='rp:peer-left'&&e.peerId===peer)clear();
		if(e.type==='configuration'){
			config=e.rtcConfiguration;
			pc?.setConfiguration(config);
			if(!mobile)pc?.restartIce();
		}
		if(!mobile)return;
		if(e.type==='sensor-status')status(e.status);
		if(e.type==='sensor-orientation'&&channel?.readyState==='open'&&channel.bufferedAmount<2048){
			const a:Angles=[e.alpha??0,e.beta??0,e.gamma??0,e.screenAngle??0];
			read(a);
			channel.send(JSON.stringify(a));
		}
	}
	async function close(){
		active=false;clear();
		await api?.request('close').catch(()=>{});
	}
	async function open(){
		if(!api){
			if(window.parent===window)throw Error('Ember의 모듈 메뉴에서 이 페이지를 열어 주세요. 모바일 연결에는 Ember가 필요합니다.');
			api=await connectEmberModule();
			if(disposed){api.dispose();return}
			api.onEvent(event);
		}
		const url=new URL(location.href);
		url.search='?sender=1';
		url.hash='';
		const roomId=Array.from(crypto.getRandomValues(new Uint8Array(6)),v=>v.toString(16).padStart(2,'0')).join('');
		try{
			const room=mobile?await api.request('join'):await api.request('open-local',{roomId,descriptor,url:url.href});
			if(disposed)return;
			config=room.rtcConfiguration;
			active=true;
			if(mobile){
				keepAwake(true);
				create(room.hostId);
				api.send(peer,{type:'gyro-join'});
			}else return room.joinUrls[0] as string;
		}catch(error){await close();throw error}
	}
	return {open,close,startSensor,dispose(){disposed=true;clear();api?.dispose()}};
}
