export interface Bridge {
	request(method:string,params?:unknown):Promise<any>;
	send(to:string,data:unknown):boolean;
	onEvent(fn:(event:any)=>void):()=>void;
	sensors:{start():Promise<{status:string}>;stop():Promise<unknown>};
	dispose():void;
}
export function connectEmberModule():Promise<Bridge>;
