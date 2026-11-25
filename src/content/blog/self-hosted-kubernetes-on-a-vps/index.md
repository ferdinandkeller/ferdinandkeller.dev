---
title: "Creating a production-ready self-hosted Kubernetes Cluster from scratch on a VPS (IPv6 compatible!)"
description: "A step-by-step guide to a production-ready, dual-stack (IPv4 + IPv6) Kubernetes cluster on a single VPS with kubeadm, containerd, Flannel and MetalLB."
pubDate: 2023-10-27
tags: ["kubernetes-cluster", "production-ready", "ipv6", "self-hosted", "dual-stack"]
mediumUrl: "https://ferdinandkeller.medium.com/creating-a-production-ready-self-hosted-kubernetes-cluster-from-scratch-on-a-vps-ipv6-compatible-660aa5018feb"
cover: "./cover.jpg"
coverAlt: ""
coverCaption: "Photo by [Growtika](https://unsplash.com/@growtika?utm_content=creditCopyText&utm_medium=referral&utm_source=unsplash) on [Unsplash](https://unsplash.com/photos/a-group-of-blue-squares-pr5lUMgocTs?utm_content=creditCopyText&utm_medium=referral&utm_source=unsplash)"
---

## Introduction

### Why

Kubernetes is quite a complex and powerful tool, and even though it can do so much, learning it isn’t difficult, as you can pick-up concepts on the go as you need them. This means that you can start using your skills from day 1, and improve your infrastructure as your knowledge expands.

Still, once you want to use it **for real** in production environments, there is a steep curve between running [minikube](https://minikube.sigs.k8s.io/docs/start/) and having a full-fledge production cluster.

Once they picked-up the basics, some might prefer to switch directly to a Kubernetes cluster managed by a cloud provider, as they offer many advantages, but we are the kind of people who like to get their hands dirty.

My goal in this article is to show you that even though Kubernetes deployment might look like trying to square the circle, it is in reality as easy as can be.

Another reason why I wrote this article is because it was hard finding precise instructions about supporting IPv6 in the cluster. My goal is to remedy this.

### Who

This article is targeted at two kind of audiences:

-   Hobbyists wanting to deploy a complete Kubernetes cluster on their home-lab, from scratch, all features included, no limitations
-   Companies that want to keep control of their data by having it on premise **and/or** are not interested in paying the crazy-ass prices imposed by all cloud providers whenever you use their managed Kubernetes services

### Disclaimers

This article makes the assumption that you are already knowledgeable about Kubernetes and Linux. You don’t have to be a pro (in which case this article is useless), but if you have never touched the tool before, it might not be the best to start here.

If that is your situation, I highly suggest you watch the “kubernetes from Zero to Hero” by “TechWorld with Nana” on Youtube. The content is pure gold. It will teach you the basics by using a Minikube cluster, which is waaay easier to start with.

<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/X48VuDVv0do" title="YouTube video" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>

Another important point I want to make clear from the beginning is that this tutorial was made using **Kubernetes 1.28** running on **Ubuntu 22.04** on a **x86 machine**. If you don’t have this exact setup, you might be able to apply what I am saying here, but there are no guarantees, as breaking changes can happen easily between versions and architectures. If that’s the case, post a comment and I will try to update this article.

Why am I making a guide specific for IPv6 ? The problem with IPv4 is that we are running out of them. And like any other resource in limited supply, it gets expensive quickly. On any cloud provider, getting another IPv4 assigned to your VPS costs at the very least 3€ per month ! So any LoadBalancer service you start costs you every month. That is not acceptable. On top of that, you would have to manually add them to your cluster when self-hosting, which is cumbersome. On the other hand, IPv6 are new and shinny, and there are so many of them that we can get them for free ! For instance, my VPS comes bundled with a single IPv4, but an entire subnet of IPv6. IPv6 becomes the obvious choice. Though be careful, not everything supports IPv6, so your milage may vary.

**Lastly : most of what I wrote here is in the** [**Kubernetes documentation**](https://kubernetes.io/docs/home/) **!** Or on the [Kubernetes Github page](https://github.com/kubernetes/kubernetes). I didn’t invent anything or went on the dark web to find it. I have to admit that the Kubernetes documentation is daunting, with hundreds of pages of instructions that can make it hard to see the bigger picture and easy to get lost. But this is a good thing. It means every question you might have has already been answered here. So once you read this guide, I highly suggest you make an effort of getting familiar with their website, looking into more details what everything means, reading all pages. It’s going to take some time, but it will be easier as you will already know what you are doing.

### My configuration

If you are a perfectionist who wants to follow **exactly** what I am doing, it’s pretty likely you are going to want to start in the exact same configuration as I.

For reference, I will be using a VPS M node from [Contabo](https://contabo.com/en/). It has 6vCPU cores, 16Gib of RAM, and a 100GB NVMe drive. This is plenty for any home-lab. Even though I am not sponsored by them, I highly suggest you give a look at Contabo’s services. They offer dirt cheap VPS (mine is less than 15€ per month), and the quality is here. On top of that they are based in Germany, and as a French guy it makes me happy to give my money to fellow European people.

## Initial Setup

Before starting anything, I am going to make a few assumptions about your current setup. My assumptions are that you have at least one VPS node, that has a single IPv4 and a range of IPv6 assigned to it. Even if you are deploying this at home, getting a range of IPv6 to use shouldn’t be hard, I will let you look into that.

These were my assumptions, but there are also requirements set by the Kubernetes tool itself:

-   You need one or more machines running some Debian compatible Linux OS. I am personally going to use Ubuntu 22.04 x86 in this demonstration. It should also work on RPM compatible distros, but I haven’t tried it. I also haven’t tried it on ARM.
-   2GiB or more of RAM per machine, else you won’t have much to play with for your pods. I have 16GiB.
-   At least 2 CPUs on the machine that is the Control-Plane. I will only create a single node cluster, but I have 6 CPUs on it.
-   Network connectivity between your nodes.
-   Each node must have a distinct MAC address and product\_uuid. This is especially important to check with VMs, as they tend to use the same MAC addresses.
-   **NO SWAP !** In case you do have some, we are going to look into how to disable it.

## Deployment

### Getting Started

I created a new M-sized VPS node on my cloud provider, and they gave me:

-   1 IPv4 to use (something like *123.123.123.123/23*).
-   1 IPv6 range to use (something like *abc:abc:abc:abc::1/64*). It has yet to be enabled on the node.
-   Credentials to login as root. We will only be using the root user.

### SSH Setup & Upgrading Packages

The first thing I do is setup my SSH. I login on the machine, create a /root/.ssh/authorized\_keys file, and paste in a public SSH key I created. I then disable password based authentication in /etc/ssh/sshd\_config by switching PasswordAuthentication to no and doing a restart using:

```sh
systemctl restart ssh
```

Nothing interesting here, you probably already know how to do that. If not, check online, it’s easy. Also upgrade your packages:

```sh
apt update && apt upgrade -y
```

### Enabling IPv6

My provider does not enable IPv6 by default, so I have to enable it manually. You might have to check with your own provider for the specifics, but it should be somewhat similar.

When I run ip addr, I get this (I changed the addresses for privacy reasons):

```text
1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000
    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00
    inet 127.0.0.1/8 scope host lo
       valid_lft forever preferred_lft forever
2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000
    link/ether 12:34:56:78:91:12 brd ff:ff:ff:ff:ff:ff
    altname enp0s18
    altname ens18
    inet 123.123.123.123/23 brd 123.123.124.255 scope global eth0
       valid_lft forever preferred_lft forever
```

As you can see, my main network interface eth0 doesn’t have an inet6 address.

I have to execute the command enable\_ipv6, which updates among other things my /etc/netplan/01-netcfg.yaml file, and now my interfaces look like this:

```text
1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000
    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00
    inet 127.0.0.1/8 scope host lo
       valid_lft forever preferred_lft forever
    inet6 ::1/128 scope host 
       valid_lft forever preferred_lft forever
2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000
    link/ether 12:34:56:78:91:12 brd ff:ff:ff:ff:ff:ff
    altname enp0s18
    altname ens18
    inet 123.123.123.123/23 brd 123.123.124.255 scope global eth0
       valid_lft forever preferred_lft forever
    inet6 abc:abc:abc:abc::1/64 scope global 
       valid_lft forever preferred_lft forever
    inet6 fe80::aaa:aaff:feaa:aaa/64 scope link 
       valid_lft forever preferred_lft forever
```

It created 3 inet6 fields: 1 for the loopback interface, and 2 for the eth0 interface.

The first one is my real address on the internet. I know it’s a range because it ends in 1 with a /64. This mean that I can use anything in the range:

-   from abc:abc:abc:abc::0000:0000:0000:0000
-   to abc:abc:abc:abc:ffff:ffff:ffff:ffff

It’s the one we are going to use. The second one is an IP assigned based on my MAC address. You can see this because it starts with fe80 and has ff:fe in the middle. You can just ignore it.

### Validating Our IP Addresses

Most people will probably join the guide at this section, as it’s likely you already know how to setup SSH, access your node, and you already have IPv4 and IPv6 enabled.

Now we are going to check that the IPs are indeed working as expected.

First thing first, let’s change the default ping app. Run:

```sh
apt install iputils-ping -y
```

There are two versions of the ping command. inetutils-ping comes from the GNU implementation, whereas the iputils-ping is the linux implementation. The second one automatically supports IPv6, so we are going to use that one instead.

Next, check that all the following commands work properly (of course replace the IPv4 and IPv6 by your own node IP):

```sh
ping localhost
ping 127.0.0.1
ping ::1
ping 123.123.123.123
ping abc:abc:abc:abc::1
```

Check them locally, on your computer. Try also to ping the last two addresses from a different computer, to see if you can access your node. For example, when I run ping6 abc:abc:abc:abc::1 on my Mac, the address resolves perfectly.

Now, for IPv4 only we wouldn’t have to do anything more. But we want to go IPv6. If you try to ping abc:abc:abc:abc::2, you might find something strange: the IP doesn’t resolve. This isn’t normal, as we got the entire subnet to our disposition. The reason is because we have a routing problem. If you run:

```sh
ip -6 route table show all
```

You will see something like that

```text
abc:abc:abc:abc::/64 dev eth0 proto kernel metric 256 pref medium
fe80::/64 dev eth0 proto kernel metric 256 pref medium
default via fe80::1 dev eth0 proto static metric 1024 pref medium
local ::1 dev lo table local proto kernel metric 0 pref medium
local abc:abc:abc:abc::1 dev eth0 table local proto kernel metric 0 pref medium
local fe80::aaa:aaff:feaa:aaa dev eth0 table local proto kernel metric 0 pref medium
multicast ff00::/8 dev eth0 table local proto kernel metric 256 pref medium
```

If you look at the local abc:abc:abc:abc::1 route, because there is a ::1, it means we are only routing the first address. To prevent this, one way is to add all the others available IPs, one by one, but it would mean an additional 18'446'744'073'709'551'616 lines. A better way is to directly route the entire subnet. Here is how to do it:

```sh
ip route delete local abc:abc:abc:abc::1
ip route add local abc:abc:abc:abc::/64 dev eth0 table local proto kernel
```

Now, you should be able to ping all the IP in our subnet, including from another computer, and they should all resolve properly. Good job !

Be careful to execute the commands with your node IP, taking into account the correct mask given by your cloud provider. Also, if you are already using IPv6 for SSH, you will get disconnected after deleting the route, and you won’t be able to reach your node anymore. If that’s the case, use the ip route replace command instead.

### IP Forwarding & Bridged Traffic

Run the following commands to enable IP forwarding and to make sure the packets will be correctly routed:

```sh
cat <<EOF | sudo tee /etc/modules-load.d/k8s.conf
overlay
br_netfilter
EOF

modprobe overlay
modprobe br_netfilter

# sysctl params required by setup, params persist across reboots
cat <<EOF | sudo tee /etc/sysctl.d/k8s.conf
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
net.ipv6.conf.all.forwarding        = 1
EOF

# Apply sysctl params without reboot
sysctl --system
```

### Disabling Swap Memory

Kubernetes doesn’t like Swap memory. For the Kubelet to start, we need to turn it off. Do it by running the command:

```sh
swapoff -a
```

It might be unnecessary, as recent versions of Kubernetes can support Swap, but this is kind of beta, so I will let you look into that yourself.

### Installing A Container Runtime

Kubernetes needs a container runtime to work. And you are probably already aware, but Kubernetes is container-runtime agnostic. You can chose anything you want, as long as the runtime support the CRI (*Container Runtime Interface*).

The one I will use is containerd. It’s the container runtime which powers Docker. Docker is like a wrapper around containerd that makes it easy to build, upload and download images, and many other things.

The simplest way to install containerd is to [install the Docker Engine](https://docs.docker.com/engine/install/). You should probably install it by using the documentation online to get the latests instructions, but here is what I am supposed to do:

```sh
# Add Docker's official GPG key:
apt-get update
apt-get -y install ca-certificates curl gnupg
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg

# Add the repository to Apt sources:
echo \
  "deb [arch="$(dpkg --print-architecture)" signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  "$(. /etc/os-release && echo "$VERSION_CODENAME")" stable" | \
  tee /etc/apt/sources.list.d/docker.list > /dev/null
apt-get update

# install docker
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

If you run docker ps, you should get the usual docker running container UI. You should also have a /etc/containerd/config.toml file.

### Enabling The CRI API

By default, our install of containerd doesn’t have the CRI plugin enabled. You can see this clearly if you run cat /etc/containerd/config.toml:

```toml
#   Copyright 2018-2022 Docker Inc.

#   Licensed under the Apache License, Version 2.0 (the "License");
#   you may not use this file except in compliance with the License.
#   You may obtain a copy of the License at

#       http://www.apache.org/licenses/LICENSE-2.0

#   Unless required by applicable law or agreed to in writing, software
#   distributed under the License is distributed on an "AS IS" BASIS,
#   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
#   See the License for the specific language governing permissions and
#   limitations under the License.

disabled_plugins = ["cri"]

#root = "/var/lib/containerd"
#state = "/run/containerd"
#subreaper = true
#oom_score = 0

#[grpc]
#  address = "/run/containerd/containerd.sock"
#  uid = 0
#  gid = 0

#[debug]
#  address = "/run/containerd/debug.sock"
#  uid = 0
#  gid = 0
#  level = "info"
```

Because "cri" is in disabled\_plugins, Kubernetes won’t be able to communicate with containerd. To solve for that, we are simply going to reset the containerd config to its defaults by running:

```sh
containerd config default > /etc/containerd/config.toml
systemctl restart containerd
```

### Enable Systemd CGroup Driver

I don’t want to go into what the cgroup driver is, so just be aware that you need it enabled. If you want to go into more details, [look here](https://kubernetes.io/docs/setup/production-environment/container-runtimes/).

To enable it, open the /etc/containerd/config.toml file, find the line that says SystemdCgroup = false, and turn it to true. You can do that using the command:

```sh
sed -i "s/SystemdCgroup = false/SystemdCgroup = true/g" /etc/containerd/config.toml
```

And run systemctl restart containerd again.

### Installing Kube Administrator

To setup our production cluster, we are going to use the kubeadm CLI. We will also need kubelet and kubectl. Here is how we install them:

```sh
# update the repo sources
apt-get update

# apt-transport-https may be a dummy package; if so, you can skip that package
apt-get install -y apt-transport-https ca-certificates curl gpg

# download the gpg key for kubernetes
curl -fsSL https://pkgs.k8s.io/core:/stable:/v1.28/deb/Release.key | gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg

# This overwrites any existing configuration in /etc/apt/sources.list.d/kubernetes.list
echo 'deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v1.28/deb/ /' | tee /etc/apt/sources.list.d/kubernetes.list

# install and holds the CLIs
apt-get update
apt-get install -y kubelet kubeadm kubectl
apt-mark hold kubelet kubeadm kubectl
```

### Creating a new DualStack cluster

Now we get to the core section of this guide. To create a new cluster, we have to use kubeadm init. But wait ! If we simply run the command like that, without specifying a --pod-network-cidr, we won’t be able to network between pods & nodes using flannel (There are other CNI, ie *Container Network Interfaces*, but this one is perfectly good for what we are trying to achieve). So usually if you were creating an IPv6 cluster, you would run something like kubeadm init --pod-network-cidr=10.244.0.0/16. But wait ! Doing this won’t allow us to use IPv6 DualStack, ie using both IPv4 and IPv6 as we see fit. We need to enable DualStack from the beginning. To achieve this, we have to specify IPv6 addresses in the parameters. So here is the command you need to run:

```sh
kubeadm init --pod-network-cidr=10.244.0.0/16,2001:db8:42:0::/56 --service-cidr=10.96.0.0/16,2001:db8:42:1::/112
```

Now the command should print a bunch of stuff on the screen. You don’t have to care much about it, and safely ignore it.

### Accessing the Cluster Using Kubectl

To access the cluster, we need to give the credentials to the kubectl CLI. To do that, run:

```sh
export KUBECONFIG=/etc/kubernetes/admin.conf
echo 'KUBECONFIG="/etc/kubernetes/admin.conf"' >> /etc/environment 
```

If you run kuebctl version, you should now get something along the lines of:

```text
Client Version: v1.28.3
Kustomize Version: v5.0.4-0.20230601165947-6ce0bf390ce3
Server Version: v1.28.3
```

### Deploying a CNI

Like I said, you need to install a CNI for your cluster to work properly. We are going to use [Flannel](https://github.com/flannel-io/flannel). Usually you would do something along the lines of:

```sh
kubectl apply -f https://github.com/flannel-io/flannel/releases/latest/download/kube-flannel.yml
```

But we can’t do that, because the default config doesn’t have IPv6 support enable. Instead download the file:

```sh
 wget https://github.com/flannel-io/flannel/releases/latest/download/kube-flannel.yml
```

And changes the rows inside it at net-conf.json to:

```json
{
  "Network": "10.244.0.0/16",
  "IPv6Network": "2001:db8:42:0::/56",
  "EnableIPv4": true,
  "EnableIPv6": true,
  "Backend": {
    "Type": "vxlan"
  }
}
```

And then apply the config by running kubectl apply -f kube-flannel.yml.

### Enabling Running Jobs

We have a single node cluster, and by default we can’t run jobs on the Control-Plane node. But that sucks because our only node is the Control-Plane. That means we can’t run any job. To remedy this, run the following command:

```sh
kubectl taint nodes --all node-role.kubernetes.io/control-plane-
```

For now, you and I only created a single node cluster. This is not good for multiple reasons:

-   It is not resilient. If our node has a problem, the entire cluster has a problem
-   If you run a job on the Control-Plane, and the job hoards all the resources, your entire cluster my become unstable and/or unreachable

To prevent this, add more nodes to the cluster and add back the taint we just removed. I will stay on the single node cluster for now, as I don’t have infinite resources to spend on backup servers.

### Support for LoadBalancer services

We are getting at the last steps here. If you already used Kubernetes before, you know that you define how and which containers to run using deployments. And to make your deployments accessible to the outside, you use Services. Especially the LoadBalancer service.

The problem with the LoadBalancer service is that it expects the outside world to give him IP addresses to LoadBalance. But for that you need an external infrastructure, like in a cloud environment. We are not an entire cloud provider, we are just ourselves.

That’s why, when using LoadBalancer on minikube, your LoadBalancers’ External IPs stays on “pending”.

But we want to use LoadBalancer. We want a Kubernetes cluster with all the features. That why we are going to use [MetalLB](https://metallb.universe.tf). Install it by running:

```sh
kubectl apply -f https://raw.githubusercontent.com/metallb/metallb/v0.13.12/config/manifests/metallb-native.yaml
```

This will install MetalLB on your cluster and will solve our LoadBalancer External IP problems. Before going to the next step, you have to wait for MetalLB to finish its installation:

```sh
watch kubectl get pods --all-namespaces
```

Once the controller and speaker pods go to the READY state, you can configure MetalLB. Create a metallb-config.yaml file, and paste in the following content:

```yaml
apiVersion: metallb.io/v1beta1
kind: IPAddressPool
metadata:
  name: first-pool
  namespace: metallb-system
spec:
  addresses:
    - 123.123.123.123/32
    - abc:abc:abc:abc::/64
```

Here we specify that MetalLB can use the specific IPv4 123.123.123.123, and can use any IPv6 in the range abc:abc:abc:abc::/64. You can adapt it to your needs of course. Apply it using kubectl apply -f metallb-config.yaml.

## Conclusion

And you are done ! Your cluster should work like any other Kubernetes Cluster, except better and cheaper.

Let’s make a test. We are going to create an NGINX deployment, as well as a LoadBalancer service. Here is the file:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nginx-deployment
  labels:
    app: nginx-deployment
spec:
  selector:
    matchLabels:
      app: nginx-app
  replicas: 1
  template:
    metadata:
      labels:
        app: nginx-app
    spec:
      containers:
        - name: nginx
          image: nginx:latest
          resources:
            limits:
              cpu: 500m
              memory: 500Mi
      restartPolicy: Always
---
apiVersion: v1
kind: Service
metadata:
  name: nginx-service
  labels:
    app: nginx-service
spec:
  selector:
    app: nginx-app
  type: LoadBalancer
  ipFamilies:
    - IPv6
  ports:
    - protocol: TCP
      port: 80
      targetPort: 80
```

Once applied, I get the information that the deployment and the service were successfully created. If I run kubectl get svc, I get this:

```text
NAME              TYPE           CLUSTER-IP            EXTERNAL-IP         PORT(S)        AGE
kubernetes        ClusterIP      10.96.0.1             <none>              443/TCP        40m
nginx-service     LoadBalancer   2001:db8:42:1::4394   abc:abc:abc:abc::   80:32738/TCP   4m6s
```

The EXTERNAL-IP assignment worked flawlessly ! And if I go in my web-browser to [http://\[abc:abc:abc:abc::\]:80,](http://[abc:abc:abc:abc::]:80,) I get the “Welcome to nginx!” message. It would have worked exactly the same with our only IPv4. And if I update the yaml file and duplicate the service and create 2 mores, here is what I get:

```text
NAME              TYPE           CLUSTER-IP            EXTERNAL-IP          PORT(S)        AGE
kubernetes        ClusterIP      10.96.0.1             <none>               443/TCP        40m
nginx-service     LoadBalancer   2001:db8:42:1::4394   abc:abc:abc:abc::    80:32738/TCP   4m6s
nginx-service-2   LoadBalancer   2001:db8:42:1::d7be   abc:abc:abc:abc::1   80:31619/TCP   7s
nginx-service-3   LoadBalancer   2001:db8:42:1::3acc   abc:abc:abc:abc::2   80:32364/TCP   7s
```

Perfection 👍

> **note:** I haven’t yet talked about reboot persitence & adding other nodes to the cluster. I will add this to the guide sometime in the following week.
